import type { DbContext } from "../../db/context.ts";

/**
 * Whether a rest for this set may keep running: the set, its exercise and
 * its workout still exist and the workout hasn't ended. (Unticking is
 * reported by the row itself, so a tick's write that hasn't landed yet
 * can't cancel the rest it just started.)
 */
export async function restSetLive(
  ctx: DbContext,
  setId: string,
  workoutId: string,
): Promise<boolean> {
  const rows = await ctx.db.all<{ n: number }>(
    `SELECT COUNT(*) AS n
       FROM sets s
       JOIN workout_exercises we ON we.id = s.workout_exercise_id
       JOIN workouts w ON w.id = we.workout_id
      WHERE s.id = ? AND w.id = ?
        AND s.deleted_at IS NULL AND we.deleted_at IS NULL
        AND w.deleted_at IS NULL AND w.ended_at IS NULL`,
    [setId, workoutId],
  );
  return (rows[0]?.n ?? 0) > 0;
}
