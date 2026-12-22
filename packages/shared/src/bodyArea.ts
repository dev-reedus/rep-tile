import type { Exercise, Muscle } from "./schemas.ts";
import type { StatsSet } from "./stats-set.ts";
import { countsForSummary } from "./training.ts";

export const BODY_AREAS = [
  "chest",
  "back",
  "legs",
  "shoulders",
  "arms",
  "core",
] as const;
export type BodyArea = (typeof BODY_AREAS)[number];

export const BODY_AREA_OF: Readonly<Record<Muscle, BodyArea>> = {
  chest: "chest",
  front_delts: "shoulders",
  side_delts: "shoulders",
  rear_delts: "shoulders",
  biceps: "arms",
  triceps: "arms",
  forearms: "arms",
  traps: "back",
  upper_back: "back",
  lats: "back",
  lower_back: "back",
  abs: "core",
  obliques: "core",
  serratus: "core",
  glutes: "legs",
  quads: "legs",
  hamstrings: "legs",
  adductors: "legs",
  abductors: "legs",
  calves: "legs",
  hip_flexors: "legs",
};

/**
 * The body areas trained, most counted sets first, by primary muscles only.
 * A set counts once per area. Ties keep the order of `entries`.
 */
export function bodyAreas(
  entries: readonly {
    exercise: Pick<Exercise, "primary_muscles">;
    sets: readonly StatsSet[];
  }[],
): BodyArea[] {
  const totals = new Map<BodyArea, number>();
  for (const { exercise, sets } of entries) {
    const count = sets.filter(countsForSummary).length;
    if (count === 0) continue;
    for (const area of new Set(
      exercise.primary_muscles.map((m) => BODY_AREA_OF[m]),
    ))
      totals.set(area, (totals.get(area) ?? 0) + count);
  }
  return [...totals].sort(([, a], [, b]) => b - a).map(([area]) => area);
}
