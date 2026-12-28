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

/**
 * A set's weight for display: a unit only when it differs from `currentUnit`
 * (and never on "BW" or a missing weight).
 */
export function setWeightText(
  s: Pick<WorkoutSet, "weight_value" | "weight_unit">,
  currentUnit: WeightUnit,
  kind: ExerciseKind,
  locale: string,
): string {
  const weight = formatWeight(s.weight_value, kind, locale) || "–";
  const loaded = s.weight_value !== null && s.weight_value !== 0;
  return loaded && s.weight_unit !== currentUnit
    ? `${weight} ${s.weight_unit}`
    : weight;
}

/** "100×5 · 100×5 · 97.5×6"; a unit only where it differs from the current one. */
export function formatLastLine(
  sets: readonly Pick<
    WorkoutSet,
    | "set_type"
    | "weight_value"
    | "weight_unit"
    | "reps"
    | "duration_sec"
    | "distance_m"
  >[],
  currentUnit: WeightUnit,
  kind: ExerciseKind,
  locale: string,
): string {
  return sets
    .map((s) => {
      const prefix = s.set_type === "warmup" ? "W " : "";
      if (s.duration_sec != null) return prefix + timedText(s);
      return `${prefix}${setWeightText(s, currentUnit, kind, locale)}×${String(s.reps ?? 0)}`;
    })
    .join(" · ");
}

export function timedText(
  s: Pick<WorkoutSet, "duration_sec" | "distance_m"> &
    Partial<Pick<WorkoutSet, "weight_unit" | "weight_value">>,
): string {
  const sec = s.duration_sec ?? 0;
  const time =
    sec < 60
      ? String(sec) + " s"
      : String(Math.floor(sec / 60)) + ":" + String(sec % 60).padStart(2, "0");
  if (s.weight_value != null && s.weight_unit && s.distance_m == null)
    return String(s.weight_value) + " " + s.weight_unit + " · " + time;
  return s.distance_m == null
    ? time
    : time + " · " + String(s.distance_m) + " m";
}
