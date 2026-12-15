import type { SetType, WeightUnit, WorkoutSet } from "@reptile/shared";

export type NewSet = {
  set_type: SetType;
  weight_value: number | null;
  weight_unit: WeightUnit;
  reps: number | null;
  rir: number | null;
};

const MAX_PREFILLED = 10;

const empty = (unit: WeightUnit): NewSet => ({
  set_type: "working",
  weight_value: null,
  weight_unit: unit,
  reps: null,
  rir: null,
});

/** Last time's sets copied as is (value and unit), without RIR; else one empty set. */
export function fromPrevious(s: WorkoutSet): NewSet {
  return {
    set_type: s.set_type,
    weight_value: s.weight_value,
    weight_unit: s.weight_unit,
    reps: s.reps,
    rir: null,
  };
}

/** Sets created when an exercise is added to a workout. */
export function initialSetsFor(
  previous: readonly WorkoutSet[],
  currentUnit: WeightUnit,
): NewSet[] {
  if (previous.length === 0) return [empty(currentUnit)];
  return previous.slice(0, MAX_PREFILLED).map(fromPrevious);
}

/** "+ Set": copy the last set here, else last time's set at this position, else empty. */
export function nextSetFor(
  previous: readonly WorkoutSet[],
  existing: readonly WorkoutSet[],
  currentUnit: WeightUnit,
): NewSet {
  const last = existing[existing.length - 1];
  if (last !== undefined) {
    return {
      set_type: last.set_type,
      weight_value: last.weight_value,
      weight_unit: last.weight_unit,
      reps: last.reps,
      rir: last.rir,
    };
  }
  const prev = previous[existing.length];
  return prev !== undefined ? fromPrevious(prev) : empty(currentUnit);
}
