import { historicalAliases } from "@reptile/exercise-data";
import { CATALOG_BY_ID, isLoggable } from "@reptile/exercise-data";
import type { Exercise } from "@reptile/shared";
import { listExercises } from "../../db/queries.ts";
import { useDbQuery, type DbQueryResult } from "../../db/react/hooks.ts";

/**
 * Custom exercises always show. Library rows show while the bundled catalog
 * has them and supports their tracking type. A library row the catalog dropped still shows while a workout
 * or routine uses it, so the user can keep logging it. Hidden rows stay in
 * the DB for history and backups.
 */
export function isVisibleExercise(
  e: Pick<Exercise, "id" | "is_custom">,
  used: ReadonlySet<string> = new Set(),
): boolean {
  if (e.is_custom) return true;
  const c = CATALOG_BY_ID.get(e.id);
  return c === undefined
    ? !historicalAliases.has(e.id) && used.has(e.id)
    : isLoggable(c.tracking);
}

/** The exercises the Exercises page and picker offer. */
export function useExercises(): DbQueryResult<Exercise[]> {
  return useDbQuery(async (ctx) => {
    const used = new Set(
      (
        await ctx.db.all<{ id: string }>(
          `SELECT exercise_id AS id FROM workout_exercises WHERE deleted_at IS NULL
           UNION SELECT exercise_id FROM routine_exercises WHERE deleted_at IS NULL`,
        )
      ).map((r) => r.id),
    );
    return (await listExercises(ctx)).filter((e) => isVisibleExercise(e, used));
  }, []);
}
