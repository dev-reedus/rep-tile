import type { ExerciseKind } from "./exercise-kind.ts";
import { countsForStats, type StatsSet } from "./stats-set.ts";
import { toKg } from "./units.ts";

export type E1rmFormula = "epley" | "brzycki";

/** Above this, e1RM estimates get unreliable, so none is given. */
export const E1RM_MAX_REPS = 12;

export function e1rm(
  weightKg: number,
  reps: number,
  formula: E1rmFormula = "epley",
): number | null {
  if (reps < 1 || reps > E1RM_MAX_REPS || weightKg <= 0) return null;
  // A single is its own 1RM (Epley would otherwise add 3.3%).
  if (reps === 1) return weightKg;
  return formula === "epley"
    ? weightKg * (1 + reps / 30)
    : (weightKg * 36) / (37 - reps);
}

/**
 * e1RM in kg of a working or failure set, or null if it doesn't qualify.
 * Bodyweight exercises never get one: their weight is added load only.
 */
export function setE1rmKg(
  s: StatsSet,
  kind: ExerciseKind,
  formula: E1rmFormula = "epley",
): number | null {
  if (kind === "bodyweight") return null;
  if (!countsForStats(s)) return null;
  if (s.set_type !== "working" && s.set_type !== "failure") return null;
  if (s.weight_value === null || s.reps === null) return null;
  return e1rm(toKg(s.weight_value, s.weight_unit), s.reps, formula);
}
