import { barIn, calculatePlates, type PlateStock } from "./plates.ts";
import type { WorkoutSet } from "./schemas.ts";
import { convertWeight, fromKg, toKg, type WeightUnit } from "./units.ts";

export type WarmupLoad = { weight: number; reps: number };
type Equipment = {
  unit: WeightUnit;
  bar: number;
  plates: readonly PlateStock[];
};
const ramp = [
  { percent: 40, reps: 8 },
  { percent: 60, reps: 5 },
  { percent: 80, reps: 3 },
];

export function hasWarmup(
  sets: readonly Pick<
    WorkoutSet,
    "set_type" | "weight_value" | "weight_unit"
  >[],
  weight: number,
  unit: WeightUnit,
) {
  return sets.some(
    (s) =>
      s.set_type === "warmup" &&
      convertWeight(s.weight_value, s.weight_unit, unit) === weight,
  );
}

/** Match the plate calculator, including paired empty bars when the gym's
 * plates and the workout use different units. */
export function warmupRamp(
  working: number,
  unit: WeightUnit,
  step: number,
  equipment: Equipment | null,
) {
  const result: (WarmupLoad & { percent: number })[] = [];
  if (!Number.isFinite(working) || working <= 0 || step <= 0) return result;
  for (const { percent, reps } of ramp) {
    const target = (working * percent) / 100;
    let weight = Math.round(target / step) * step;
    if (equipment) {
      const { bar, plates, unit: gym } = equipment;
      const { total } = calculatePlates({
        bar,
        plates,
        target: fromKg(toKg(target, unit), gym),
      });
      weight =
        total === bar
          ? barIn({ value: bar, unit: gym }, unit)
          : (convertWeight(total, gym, unit) ?? 0);
    }
    if (weight > 0 && weight < working && weight > (result.at(-1)?.weight ?? 0))
      result.push({ weight, reps, percent });
  }
  return result;
}
