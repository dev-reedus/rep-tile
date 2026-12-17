import {
  CATALOG,
  CATALOG_VERSION,
  type CatalogExercise,
} from "@reptile/exercise-data";
import { encodeRow, normalizeTimestamps } from "./codec.ts";
import type { DbContext } from "./context.ts";
import type { SqlDriver, SqlValue } from "./driver.ts";
import { SETTING_IDS } from "./settings.ts";
import { TABLES } from "./tables.ts";

/** Library-owned columns a catalog update may change. Rest time, bar weight and deletion are the user's. */
const LIBRARY_COLUMNS = [
  "name",
  "aliases",
  "equipment",
  "primary_muscles",
  "secondary_muscles",
  "image_key",
] as const;

function libraryRow(e: CatalogExercise, now: string): Record<string, unknown> {
  return {
    id: e.id,
    created_at: now,
    updated_at: now,
    deleted_at: null,
    user_id: null,
    name: e.names.en,
    aliases: [...e.aliases.en, e.names.it, ...e.aliases.it],
    equipment: e.equipment,
    primary_muscles: e.primary,
    secondary_muscles: e.secondary,
    is_custom: false,
    default_rest_sec: e.defaultRestSec,
    unit_override: null,
    image_key: e.media?.mediaId ?? null,
    source: "seed",
    bar_weight_value: null,
    bar_weight_unit: null,
  };
}

/**
 * Inserts missing library rows and writes the catalog's library-owned
 * columns over existing seed rows (inside the caller's transaction). Never
 * touches custom rows, rest times, bar weights or deletions; writes no outbox
 * rows (every device ships the same catalog). Import calls it too, so an old
 * backup cannot bring back an earlier catalog's fields.
 */
export async function applyCatalog(
  tx: SqlDriver,
  catalog: readonly CatalogExercise[],
  now: string,
): Promise<void> {
  const spec = TABLES.exercises;
  const cols = spec.columns;
  const index = (c: string) => cols.indexOf(c);
  const existing = new Map(
    (
      await tx.all<Record<string, SqlValue>>(
        `SELECT id, source, ${LIBRARY_COLUMNS.join(", ")} FROM exercises`,
      )
    ).map((r) => [String(r.id), r]),
  );
  for (const e of catalog) {
    const row = spec.schema.parse(
      normalizeTimestamps(spec, libraryRow(e, now)),
    ) as Record<string, unknown>;
    const values = encodeRow(spec, row);
    const current = existing.get(e.id);
    if (current === undefined) {
      await tx.run(
        `INSERT INTO exercises (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
        values,
      );
      continue;
    }
    if (current.source !== "seed") continue;
    const next = LIBRARY_COLUMNS.map((c) => values[index(c)] ?? null);
    if (LIBRARY_COLUMNS.every((c, i) => current[c] === next[i])) continue;
    await tx.run(
      `UPDATE exercises SET ${LIBRARY_COLUMNS.map((c) => `${c} = ?`).join(", ")}, updated_at = ? WHERE id = ?`,
      [...next, now, e.id],
    );
  }
}

/** The stored catalog version; a missing or unreadable value counts as none. */
async function storedVersion(tx: SqlDriver): Promise<number | null> {
  const rows = await tx.all<{ value: string }>(
    "SELECT value FROM settings WHERE id = ? AND deleted_at IS NULL",
    [SETTING_IDS.catalog_version],
  );
  const raw = rows[0];
  if (raw === undefined) return null;
  try {
    const v: unknown = JSON.parse(raw.value);
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/**
 * Brings the library rows in line with the bundled catalog, once per catalog
 * version (see applyCatalog). Rows the catalog dropped stay (history uses
 * them). A stored version at or above `version` (e.g. after a downgrade)
 * skips the sync.
 */
export async function syncCatalog(
  ctx: DbContext,
  catalog: readonly CatalogExercise[] = CATALOG,
  version: number = CATALOG_VERSION,
): Promise<"skipped" | "synced"> {
  const now = ctx.now();
  return ctx.db.transaction(async (tx) => {
    const stored = await storedVersion(tx);
    if (stored !== null && stored >= version) return "skipped";
    await applyCatalog(tx, catalog, now);
    await tx.run(
      `INSERT INTO settings (id, created_at, updated_at, deleted_at, user_id, key, value)
       VALUES (?, ?, ?, NULL, NULL, 'catalog_version', ?)
       ON CONFLICT (id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, deleted_at = NULL`,
      [SETTING_IDS.catalog_version, now, now, JSON.stringify(version)],
    );
    return "synced";
  });
}
