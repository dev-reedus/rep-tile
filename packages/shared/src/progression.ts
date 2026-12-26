import type { StatsSet } from "./stats-set.ts";
import type { RoutineExercise } from "./schemas.ts";

/** Only prescribed working/failure sets count toward the threshold. */
export function progressionSets<T extends StatsSet>(
  row: Pick<
    RoutineExercise,
    "target_sets" | "target_reps_min" | "target_reps_max" | "progression_step"
  >,
  sets: readonly T[],
) {
  const step = row.progression_step;
  const live = sets.filter((s) => s.deleted_at === null);
  const warmups = live.filter(
    (s) => s.set_type === "warmup" && s.completed_at !== null,
  );
  const work = live
    .filter((s) => s.set_type === "working" || s.set_type === "failure")
    .slice(0, row.target_sets);
  const advance =
    step != null &&
    step > 0 &&
    row.target_sets > 0 &&
    row.target_reps_min > 0 &&
    work.length === row.target_sets &&
    work.every(
      (s) =>
        s.completed_at !== null &&
        (s.reps ?? 0) >= row.target_reps_max &&
        (s.weight_value ?? 0) > 0,
    );
  const completed = work.filter((s) => s.completed_at !== null);
  return {
    advance,
    previous: [
      ...warmups,
      ...completed.map((s) =>
        advance && s.weight_value !== null
          ? {
              ...s,
              weight_value: Math.round((s.weight_value + step) * 100) / 100,
              reps: row.target_reps_min,
            }
          : s,
      ),
    ],
  };
}
