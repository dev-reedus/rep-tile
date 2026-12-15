import { getActiveWorkout } from "../../db/queries.ts";
import { useDbQuery } from "../../db/react/hooks.ts";

export function useActiveWorkout() {
  return useDbQuery((ctx) => getActiveWorkout(ctx), []);
}
