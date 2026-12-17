import { CATALOG_BY_ID, isLoggable } from "@reptile/exercise-data";
import type { Exercise } from "@reptile/shared";
import { listExercises } from "../../db/queries.ts";
import { useDbQuery, type DbQueryResult } from "../../db/react/hooks.ts";

/**
 * Custom exercises always show. Library rows show while the bundled catalog
 * has them and the app can log them (timed and distance ones wait for those
 * set types); hidden rows stay in the DB for history and backups.
 */
export function isVisibleExercise(
  e: Pick<Exercise, "id" | "is_custom">,
): boolean {
  if (e.is_custom) return true;
  const c = CATALOG_BY_ID.get(e.id);
  return c !== undefined && isLoggable(c.tracking);
}

/** The exercises the Exercises page and picker offer. */
export function useExercises(): DbQueryResult<Exercise[]> {
  return useDbQuery(
    async (ctx) => (await listExercises(ctx)).filter(isVisibleExercise),
    [],
  );
}
