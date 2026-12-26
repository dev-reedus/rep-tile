import type { DbContext } from "./context.ts";
import type { SqlDriver } from "./driver.ts";
import { recordChanges } from "./outbox.ts";
import type { TableName } from "./tables.ts";

// Keep IDs, links and deletion metadata. Clear content with neutral values
// that old backup readers can still decode. Never change bundled exercises.
const clearFields: Record<TableName, string> = {
  exercises: `name = '—', aliases = '[]', equipment = 'other', primary_muscles = '[]',
    secondary_muscles = '[]', default_rest_sec = 0, unit_override = NULL,
    image_key = NULL, bar_weight_value = NULL, bar_weight_unit = NULL`,
  plans: "name = '—'",
  plan_routines: "position = 0",
  routines: "name = '—', notes = NULL, position = 0",
  routine_exercises: `position = 0, target_sets = 0, target_reps_min = 0, target_reps_max = 0,
    rest_sec = 0, progression_step = NULL, group_id = NULL`,
  workouts: `title = NULL, notes = NULL, started_at = deleted_at, ended_at = deleted_at,
    timezone = 'UTC', local_date = substr(deleted_at,1,10), routine_id = NULL`,
  workout_exercises: "notes = NULL, position = 0, group_id = NULL",
  sets: `position = 0, set_type = 'working', weight_value = NULL, weight_unit = 'kg',
    reps = NULL, duration_sec = NULL, distance_m = NULL, rir = NULL, completed_at = NULL`,
};
const tables = Object.keys(clearFields) as TableName[];
export type PurgePreview = {
  rows: { table: TableName; ids: string[] }[];
  retained: number;
};

// Historical workouts and routines still display data from retired exercises.
const referenced = `id IN (
  SELECT exercise_id FROM workout_exercises WHERE deleted_at IS NULL
  UNION SELECT exercise_id FROM routine_exercises WHERE deleted_at IS NULL
)`;

async function preview(db: SqlDriver): Promise<PurgePreview> {
  const result: PurgePreview = { rows: [], retained: 0 };
  for (const table of tables) {
    const rows = await db.all<{ id: string; in_use: number }>(
      `SELECT id, ${table === "exercises" ? referenced : "0"} AS in_use FROM ${table}
    WHERE deleted_at IS NOT NULL ${table === "exercises" ? "AND is_custom = 1" : ""}
    AND NOT EXISTS (SELECT 1 FROM purged_rows WHERE table_name = ? AND row_id = ${table}.id)
    ORDER BY id`,
      [table],
    );
    const ids = rows.filter((row) => !row.in_use).map((row) => row.id);
    result.retained += rows.length - ids.length;
    if (ids.length) result.rows.push({ table, ids });
  }
  return result;
}

export function previewPurge(ctx: DbContext) {
  return ctx.db.transaction(preview);
}

export function purgeDeleted(ctx: DbContext, confirmed: PurgePreview) {
  return ctx.db.transaction(async (tx) => {
    const current = await preview(tx);
    if (JSON.stringify(current) !== JSON.stringify(confirmed)) return false;
    const now = ctx.now();
    for (const { table, ids } of current.rows) {
      for (let i = 0; i < ids.length; i += 400) {
        const chunk = ids.slice(i, i + 400);
        await tx.run(
          `UPDATE ${table} SET ${clearFields[table]}, updated_at = ?
         WHERE deleted_at IS NOT NULL AND id IN (${chunk.map(() => "?").join(",")})`,
          [now, ...chunk],
        );
        await tx.run(
          `INSERT INTO purged_rows (table_name,row_id) VALUES ${chunk.map(() => "(?,?)").join(",")}`,
          chunk.flatMap((id) => [table, id]),
        );
      }
      await recordChanges(
        tx,
        table,
        ids.map((id) => ({ id, op: "delete" })),
        now,
      );
    }
    return true;
  });
}
