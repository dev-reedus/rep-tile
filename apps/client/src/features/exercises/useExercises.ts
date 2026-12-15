import type { Exercise } from "@reptile/shared";
import { listExercises } from "../../db/queries.ts";
import { useDbQuery, type DbQueryResult } from "../../db/react/hooks.ts";

export function useExercises(): DbQueryResult<Exercise[]> {
  return useDbQuery((ctx) => listExercises(ctx), []);
}
