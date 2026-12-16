import type { DbContext } from "../../db/context.ts";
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
 * `UPGRADES[n]` turns a version-n file into version n+1. None yet.
 */
const UPGRADES: Record<
  number,
  (file: Record<string, unknown>) => Record<string, unknown>
> = {};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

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
  for (const table of EXPORT_TABLES) {
    const ids = data[table].map((r) => r.id);
    if (new Set(ids).size !== ids.length)
      return { ok: false, error: "invalid" };
  }
  // Every live row's parent must be in the file (exports carry every row,
  // tombstones included), so a damaged file is refused before any write.
  const ids = new Map<string, Set<string>>(
    EXPORT_TABLES.map((t) => [t, new Set(data[t].map((r) => r.id))]),
  );
  for (const table of EXPORT_TABLES) {
    for (const { column, table: parent } of TABLES[table].parents) {
      const parentIds = ids.get(parent);
      for (const row of data[table] as Record<string, unknown>[]) {
        const ref = row[column];
        if (row.deleted_at !== null || typeof ref !== "string") continue;
        if (parentIds?.has(ref) !== true)
          return { ok: false, error: "invalid" };
      }
    }
  }
  for (const s of data.settings) {
    const id = (SETTING_IDS as Record<string, string>)[s.key];
    if (id !== undefined && id !== s.id) return { ok: false, error: "invalid" };
  }
  return { ok: true, file: parsed.data };
}

/** The phone's own live workouts, routines and custom exercises. */
async function phoneCounts(db: SqlDriver): Promise<ContentCounts> {
  const rows = await db.all<ContentCounts>(
    `SELECT (SELECT COUNT(*) FROM workouts WHERE deleted_at IS NULL) AS workouts,
            (SELECT COUNT(*) FROM routines WHERE deleted_at IS NULL) AS routines,
            (SELECT COUNT(*) FROM exercises WHERE deleted_at IS NULL AND is_custom = 1) AS customExercises`,
  );
  return rows[0] ?? { workouts: 0, routines: 0, customExercises: 0 };
}

/** Any live workout, routine or custom exercise (the library doesn't count). */
export async function hasUserData(ctx: DbContext): Promise<boolean> {
  const c = await phoneCounts(ctx.db);
  return c.workouts + c.routines + c.customExercises > 0;
}

export type ImportMode = "merge" | "replace";
export type ImportError = "missing_parent" | "workout_in_progress";
export type ImportResult =
  { ok: true; counts: ContentCounts } | { ok: false; error: ImportError };

class MissingParent extends Error {}

type Raw = Record<string, unknown> & { id: string; updated_at: string };

/** Rows Replace removes when the file lacks them: the user's own, never the library. */
const OWN_ROWS: Record<(typeof EXPORT_TABLES)[number], string> = {
  exercises: "AND is_custom = 1",
  routines: "",
  routine_exercises: "",
  workouts: "",
  workout_exercises: "",
  sets: "",
};

async function softDeleteMissing(
  tx: SqlDriver,
  table: (typeof EXPORT_TABLES)[number],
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
      const orphans = await tx.all<{ id: string }>(
        `SELECT c.id ${join} AND p.deleted_at IS NOT NULL`,
      );
      for (const o of orphans) await softDeleteCascade(tx, spec, o.id, now);
    }
  }
}

/**
 * Imports a checked backup in one transaction: all of it lands or nothing
 * changes. Merge: per row, the later updated_at wins (deletions included).
 * Replace: the file's rows become the newest state (updated_at = now) and
 * the user's own rows missing from it are deleted; the library and settings
 * the file lacks stay.
 */
export async function importExport(
  ctx: DbContext,
  file: ExportFile,
  mode: ImportMode,
): Promise<ImportResult> {
  if ((await getActiveWorkout(ctx)) !== null)
    return { ok: false, error: "workout_in_progress" };
  const now = ctx.now();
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
      const settings = file.data.settings.filter(
        (s) => !LOCAL_SETTINGS.includes(s.key) && s.key in SETTING_IDS,
      );
      await putSettings(
        tx,
        await toWrite(tx, "settings", settings, mode, now),
        now,
      );
      await settleParents(
        tx,
        now,
        new Map(
          EXPORT_TABLES.map((t) => [t, new Set(file.data[t].map((r) => r.id))]),
        ),
      );
      counts = await phoneCounts(tx);
    });
  } catch (e) {
    if (e instanceof MissingParent)
      return { ok: false, error: "missing_parent" };
    throw e;
  }
  if (counts === undefined) throw new Error("import finished without counts");
  return { ok: true, counts };
}

/** Merge: rows newer than the phone's (or new). Replace: every row, stamped now. */
async function toWrite<R extends { id: string; updated_at: string }>(
  tx: SqlDriver,
  table: string,
  rows: R[],
  mode: ImportMode,
  now: string,
): Promise<R[]> {
  if (mode === "replace") return rows.map((r) => ({ ...r, updated_at: now }));
  const phone = new Map(
    (
      await tx.all<{ id: string; updated_at: string }>(
        `SELECT id, updated_at FROM ${table}`,
      )
    ).map((r) => [r.id, r.updated_at]),
  );
  return rows.filter((r) => {
    const mine = phone.get(r.id);
    return mine === undefined || mine < r.updated_at;
  });
}
