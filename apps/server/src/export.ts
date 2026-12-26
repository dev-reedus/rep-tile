import { CATALOG_BY_ID, libraryRow } from "@reptile/exercise-data";
import {
  ExportFileSchema,
  FORMAT_VERSION,
  Snapshot,
  validExport,
  redactDeletedNotes,
  type ExportData,
} from "@reptile/shared";
import type { Pool } from "pg";

// A single query gives one consistent snapshot even when another device pushes.
export async function exportDiary(pool: Pool, user: string) {
  const { rows } = await pool.query<{ snapshot: unknown }>(
    `SELECT snapshot FROM sync_rows WHERE user_id=$1 AND NOT snapshot ? 'expired' ORDER BY table_name,row_id`,
    [user],
  );
  const data: ExportData = {
    exercises: [],
    plans: [],
    plan_routines: [],
    routines: [],
    routine_exercises: [],
    workouts: [],
    workout_exercises: [],
    sets: [],
    settings: [],
  };
  for (const { snapshot } of rows) {
    const { table, row } = Snapshot.parse(snapshot);

    const target: unknown[] = data[table];
    target.push("notes" in row ? redactDeletedNotes(row) : row);
  }
  // Sync omits untouched built-ins. An old baseline prevents defaults from
  // overwriting a user's adjustments during Merge.
  const present = new Set(data.exercises.map((e) => e.id));
  for (const item of [...data.routine_exercises, ...data.workout_exercises]) {
    if (present.has(item.exercise_id)) continue;
    const seed = CATALOG_BY_ID.get(item.exercise_id);
    if (seed) {
      data.exercises.push(libraryRow(seed, "1970-01-01T00:00:00.000Z"));
      present.add(seed.id);
    }
  }
  // A different device might still be uploading the referenced parents.
  if (!validExport(data)) return null;
  return ExportFileSchema.parse({
    app: "reptile",
    format_version: FORMAT_VERSION,
    schema_version: 9,
    exported_at: new Date().toISOString(),
    data,
  });
}
