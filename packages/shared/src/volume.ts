import { countsForStats, type StatsSet } from "./stats-set.ts";
import { toKg } from "./units.ts";

/**
 * Σ weight_kg × reps over working, drop and failure sets.
 * Warm-ups, unfinished and deleted sets are excluded; assisted (negative)
 * and missing weights contribute 0.
 */
export function sessionVolumeKg(sets: readonly StatsSet[]): number {
  let total = 0;
  for (const s of sets) {
    if (!countsForStats(s) || s.reps === null) continue;
    total += Math.max(0, toKg(s.weight_value ?? 0, s.weight_unit)) * s.reps;
  }
  return total;
}
