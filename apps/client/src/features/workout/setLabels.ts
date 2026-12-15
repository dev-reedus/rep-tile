import type { ExerciseKind, WeightUnit, WorkoutSet } from "@reptile/shared";
import { formatWeight } from "./weight.ts";

/** "W" for warm-ups; others numbered 1..n, with "D" (drop) and "F" (failure) suffixes. */
export function setLabels(
  sets: readonly Pick<WorkoutSet, "set_type">[],
): string[] {
  let n = 0;
  return sets.map(({ set_type }) => {
    if (set_type === "warmup") return "W";
    n++;
    const suffix =
      set_type === "drop" ? "D" : set_type === "failure" ? "F" : "";
    return `${String(n)}${suffix}`;
  });
}

/** "100×5 · 100×5 · 97.5×6"; a unit only where it differs from the current one. */
export function formatLastLine(
  sets: readonly Pick<
    WorkoutSet,
    "set_type" | "weight_value" | "weight_unit" | "reps"
  >[],
  currentUnit: WeightUnit,
  kind: ExerciseKind,
  locale: string,
): string {
  return sets
    .map((s) => {
      const weight = formatWeight(s.weight_value, kind, locale) || "–";
      const unit =
        s.weight_unit !== currentUnit && kind === "weighted"
          ? ` ${s.weight_unit}`
          : "";
      const prefix = s.set_type === "warmup" ? "W " : "";
      return `${prefix}${weight}${unit}×${String(s.reps ?? 0)}`;
    })
    .join(" · ");
}
