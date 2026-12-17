import { z } from "zod";
import { WeightUnitSchema, type Setting } from "@reptile/shared";
import { isLanguage } from "../../i18n/language.ts";
import { isThemeSetting } from "../../theme/theme.ts";
import { PlateListsSchema, isValidPlate } from "../plates/plates.ts";
import type { DbContext } from "../../db/context.ts";
import { CATALOG } from "@reptile/exercise-data";
import { applyCatalog } from "../../db/catalogSync.ts";
import { normalizeTimestamps } from "../../db/codec.ts";
import type { SqlDriver } from "../../db/driver.ts";
import { recordChanges } from "../../db/outbox.ts";
import { getActiveWorkout } from "../../db/queries.ts";
import { putRows, softDeleteCascade } from "../../db/repository.ts";
import { putSettings, SETTING_IDS } from "../../db/settings.ts";
import { TABLES } from "../../db/tables.ts";
import {
  EXPORT_TABLES,
  ExportFileSchema,
  FORMAT_VERSION,
  LOCAL_SETTINGS,
  type ContentCounts,
  type ExportFile,
} from "./format.ts";

export type ReadError =
  "not_json" | "not_reptile" | "newer_version" | "invalid";
export type ReadResult =
  { ok: true; file: ExportFile } | { ok: false; error: ReadError };

/**
 * Upgrade steps from older format versions, keyed by the version they read:
 * `UPGRADES[n]` turns a version-n file into version n+1.
 */
const UPGRADES: Record<
  number,
  (file: Record<string, unknown>) => Record<string, unknown>
> = {
  // Legacy sets have no time or distance. Missing optional fields encode as SQL NULL.
  2: (file) => file,
  1: (file) => ({
    ...file,
    data: isRecord(file.data)
      ? { ...file.data, plans: [], plan_routines: [] }
      : file.data,
  }),
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Validate settings with a defined client format. Future keys are ignored on import. */
function validSetting({ key, value }: Setting): boolean {
  switch (key) {
    case "favorite_exercises":
      return z.array(z.uuid()).safeParse(value).success;
    case "weight_unit":
    case "plates_unit":
      return WeightUnitSchema.safeParse(value).success;
    case "language":
      return isLanguage(value);
    case "theme":
      return isThemeSetting(value);
    case "keep_awake":
    case "rest_sound":
    case "rest_vibration":
      return typeof value === "boolean";
    case "plates": {
      const parsed = PlateListsSchema.safeParse(value);
      return (
        parsed.success &&
        Object.values(parsed.data).every(
          (list) =>
            list.every((p) => isValidPlate(p.weight)) &&
            new Set(list.map((p) => p.weight)).size === list.length,
        )
      );
    }
    default:
      return true;
  }
}

/** Parses and checks a backup file's text. Never touches the DB. */
export function readExport(text: string): ReadResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "not_json" };
  }
  if (
    !isRecord(raw) ||
    raw.app !== "reptile" ||
    typeof raw.format_version !== "number"
  )
    return { ok: false, error: "not_reptile" };
  if (raw.format_version > FORMAT_VERSION)
    return { ok: false, error: "newer_version" };

  let file = raw;
  for (let v = raw.format_version; v < FORMAT_VERSION; v++) {
    const step = UPGRADES[v];
    if (step === undefined) return { ok: false, error: "invalid" };
    file = { ...step(file), format_version: v + 1 };
  }
  const parsed = ExportFileSchema.safeParse(file);
  if (!parsed.success) return { ok: false, error: "invalid" };

  const { data } = parsed.data;
  const invalid = { ok: false, error: "invalid" } as const;
  let active = 0;
  for (const w of data.workouts) {
    if (
      w.ended_at !== null &&
      Date.parse(w.ended_at) < Date.parse(w.started_at)
    )
      w.ended_at = w.started_at;
    if (w.deleted_at === null && w.ended_at === null && ++active > 1)
      return invalid;
  }
  const parents = new Map<string, Map<string, string | null>>();
  for (const table of EXPORT_TABLES) {
    const rows = new Map(data[table].map((r) => [r.id, r.deleted_at] as const));
    if (rows.size !== data[table].length) return invalid;
    parents.set(table, rows);
  }
  for (const table of EXPORT_TABLES) {
    for (const { column, table: parent } of TABLES[table].parents) {
      // Historical links to retired exercises and routines remain valid.
      const cascades = TABLES[parent].children.some(
        (ch) => ch.table === table && ch.column === column,
      );
      const parentRows = parents.get(parent);
      for (const row of data[table] as Record<string, unknown>[]) {
        const ref = row[column];
        if (row.deleted_at !== null || typeof ref !== "string") continue;
        const deleted = parentRows?.get(ref);
        if (deleted === undefined || (cascades && deleted !== null))
          return invalid;
      }
    }
  }
  const keys = new Set<string>();
  const ids = new Set<string>();
  for (const s of data.settings) {
    if (keys.has(s.key) || ids.has(s.id)) return invalid;
    keys.add(s.key);
    ids.add(s.id);
    if (!Object.hasOwn(SETTING_IDS, s.key)) continue;
    if (SETTING_IDS[s.key as keyof typeof SETTING_IDS] !== s.id) return invalid;
  }
  return { ok: true, file: parsed.data };
}

/** The phone's own live workouts, plans, routines and custom exercises. */
async function phoneCounts(db: SqlDriver): Promise<ContentCounts> {
  const rows = await db.all<ContentCounts>(
    `SELECT (SELECT COUNT(*) FROM workouts WHERE deleted_at IS NULL) AS workouts,
            (SELECT COUNT(*) FROM plans WHERE deleted_at IS NULL) AS plans,
            (SELECT COUNT(*) FROM routines WHERE deleted_at IS NULL) AS routines,
            (SELECT COUNT(*) FROM exercises WHERE deleted_at IS NULL AND is_custom = 1) AS customExercises`,
  );
  return rows[0] ?? { workouts: 0, plans: 0, routines: 0, customExercises: 0 };
}

/** Any live workout, routine or custom exercise (the library doesn't count). */
export async function hasUserData(ctx: DbContext): Promise<boolean> {
  const c = await phoneCounts(ctx.db);
  return c.workouts + c.plans + c.routines + c.customExercises > 0;
}

/** An empty diary may still have cleared IDs that only Replace can restore. */
export async function needsImportChoice(ctx: DbContext): Promise<boolean> {
  return (
    (await hasUserData(ctx)) ||
    (await ctx.db.all("SELECT 1 FROM purged_rows LIMIT 1")).length > 0
  );
}

export type ImportMode = "merge" | "replace";
export type ImportError = "missing_parent" | "workout_in_progress";
export type ImportResult =
  | { ok: true; counts: ContentCounts; skippedSettings?: number }
  | { ok: false; error: ImportError };

class MissingParent extends Error {}

type Raw = Record<string, unknown> & { id: string; updated_at: string };

/** Rows Replace removes when the file lacks them: the user's own, never the library. */
const OWN_ROWS = {
  settings: "",
  exercises: "AND is_custom = 1",
  plans: "",
  plan_routines: "",
  routines: "",
  routine_exercises: "",
  workouts: "",
  workout_exercises: "",
  sets: "",
};

async function softDeleteMissing(
  tx: SqlDriver,
  table: keyof typeof OWN_ROWS,
  keep: ReadonlySet<string>,
  now: string,
): Promise<void> {
  const live = await tx.all<{ id: string }>(
    `SELECT id FROM ${table} WHERE deleted_at IS NULL ${OWN_ROWS[table]}`,
  );
  const gone = live.map((r) => r.id).filter((id) => !keep.has(id));
  for (let i = 0; i < gone.length; i += 500) {
    const chunk = gone.slice(i, i + 500);
    await tx.run(
      `UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id IN (${chunk.map(() => "?").join(", ")})`,
      [now, now, ...chunk],
    );
  }
  await recordChanges(
    tx,
    table,
    gone.map((id) => ({ id, op: "delete" as const })),
    now,
  );
}

/**
 * After the writes: a live row whose parent exists nowhere fails the import;
 * a live row whose parent is deleted goes too, along the edges a normal
 * delete cascades over (a workout whose routine was deleted is fine).
 */
async function settleParents(
  tx: SqlDriver,
  now: string,
  fromFile: ReadonlyMap<string, ReadonlySet<string>>,
): Promise<void> {
  for (const table of EXPORT_TABLES) {
    const spec = TABLES[table];
    for (const { column, table: parent } of spec.parents) {
      const join = `FROM ${table} c LEFT JOIN ${parent} p ON p.id = c.${column}
        WHERE c.deleted_at IS NULL AND c.${column} IS NOT NULL`;
      // Rows the phone already had are its own business; only the file's
      // rows can make this import fail.
      const missing = await tx.all<{ id: string }>(
        `SELECT c.id ${join} AND p.id IS NULL`,
      );
      if (missing.some((m) => fromFile.get(table)?.has(m.id) === true))
        throw new MissingParent();
      const cascades = TABLES[parent].children.some(
        (ch) => ch.table === table && ch.column === column,
      );
      if (!cascades) continue;
      const orphans = await tx.all<{ id: string; updated_at: string }>(
        `SELECT c.id,c.updated_at ${join} AND p.deleted_at IS NOT NULL`,
      );
      for (const o of orphans)
        await softDeleteCascade(tx, spec, o.id, now, o.updated_at);
    }
  }
}

/**
 * Imports a checked backup in one transaction: all of it lands or nothing
 * changes. Merge: per row, the later updated_at wins (deletions included).
 * Replace: the file's rows become the newest state (updated_at = now) and
 * the user's own rows missing from it are deleted; library exercises and device-only settings stay.
 */
export async function importExport(
  ctx: DbContext,
  file: ExportFile,
  mode: ImportMode,
): Promise<ImportResult> {
  if ((await getActiveWorkout(ctx)) !== null)
    return { ok: false, error: "workout_in_progress" };
  const now = ctx.now();
  // Keep the IDs of invalid preferences in Replace's keep set. Only
  // genuinely absent preferences should revert to their defaults.
  const portable = file.data.settings.filter(
    (s) => !LOCAL_SETTINGS.includes(s.key) && Object.hasOwn(SETTING_IDS, s.key),
  );
  const settings = portable.filter(
    (s) => s.deleted_at !== null || validSetting(s),
  );
  const skippedSettings = portable.length - settings.length;
  let counts: ContentCounts | undefined;
  try {
    await ctx.db.transaction(async (tx) => {
      for (const table of EXPORT_TABLES) {
        const spec = TABLES[table];
        const rows = (file.data[table] as Record<string, unknown>[]).map(
          (r) => normalizeTimestamps(spec, r) as Raw,
        );
        await putRows(
          tx,
          table,
          await toWrite(tx, table, rows, mode, now),
          now,
        );
        if (mode === "replace")
          await softDeleteMissing(
            tx,
            table,
            new Set(rows.map((r) => r.id)),
            now,
          );
      }
      await putSettings(
        tx,
        await toWrite(tx, "settings", settings, mode, now),
        now,
      );
      if (mode === "replace") {
        const keep = new Set(portable.map((s) => s.id));
        for (const [key, id] of Object.entries(SETTING_IDS)) {
          if (LOCAL_SETTINGS.includes(key)) keep.add(id);
        }
        await softDeleteMissing(tx, "settings", keep, now);
      }
      await settleParents(
        tx,
        now,
        new Map(
          EXPORT_TABLES.map((t) => [t, new Set(file.data[t].map((r) => r.id))]),
        ),
      );
      // Library fields belong to the bundled catalog, not the backup.
      await applyCatalog(tx, CATALOG, now);
      counts = await phoneCounts(tx);
    });
  } catch (e) {
    if (e instanceof MissingParent)
      return { ok: false, error: "missing_parent" };
    throw e;
  }
  if (counts === undefined) throw new Error("import finished without counts");
  return {
    ok: true,
    counts,
    ...(skippedSettings > 0 ? { skippedSettings } : {}),
  };
}

/** Merge: rows newer than the phone's (or new). Replace: every row, stamped now. */
async function toWrite<R extends { id: string; updated_at: string }>(
  tx: SqlDriver,
  table: string,
  rows: R[],
  mode: ImportMode,
  now: string,
): Promise<R[]> {
  // Only an explicit Replace may restore purged IDs. Even a backup from a
  // device with a fast clock cannot bring them back through Merge.
  const protectedIds = new Set(
    (
      await tx.all<{ row_id: string }>(
        "SELECT row_id FROM purged_rows WHERE table_name = ?",
        [table],
      )
    ).map((r) => r.row_id),
  );
  if (mode === "replace") {
    const ids = rows.map((row) => row.id).filter((id) => protectedIds.has(id));
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500);
      await tx.run(
        `DELETE FROM purged_rows WHERE table_name = ? AND row_id IN (${chunk.map(() => "?").join(",")})`,
        [table, ...chunk],
      );
    }
    return rows.map((r) => ({ ...r, updated_at: now }));
  }
  const phone = new Map(
    (
      await tx.all<{ id: string; updated_at: string }>(
        `SELECT id, updated_at FROM ${table}`,
      )
    ).map((r) => [r.id, r.updated_at]),
  );
  return rows.filter((r) => {
    if (protectedIds.has(r.id)) return false;
    const mine = phone.get(r.id);
    return mine === undefined || mine < r.updated_at;
  });
}
