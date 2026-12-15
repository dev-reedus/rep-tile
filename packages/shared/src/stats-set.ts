import type { SetType } from "./schemas.ts";
import type { WeightUnit } from "./units.ts";

/** The fields of a set that analytics (volume, e1RM, PRs) need. */
export type StatsSet = {
  id: string;
  set_type: SetType;
  weight_value: number | null;
  weight_unit: WeightUnit;
  reps: number | null;
  completed_at: string | null;
  deleted_at: string | null;
};

/** True for a done, non-deleted, non-warm-up set with at least one rep. */
export function countsForStats(s: StatsSet): boolean {
  return (
    s.deleted_at === null &&
    s.completed_at !== null &&
    s.reps !== null &&
    s.reps > 0 &&
    s.set_type !== "warmup"
  );
}
