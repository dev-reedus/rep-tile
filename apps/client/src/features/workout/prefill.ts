import { isCarry, isAssisted } from "@reptile/exercise-data";
import type { SetType, WeightUnit, WorkoutSet } from "@reptile/shared";

export type NewSet = {
  set_type: SetType;
  weight_value: number | null;
  weight_unit: WeightUnit;
  reps: number | null;
  duration_sec?: number | null;
  distance_m?: number | null;
  rir: number | null;
};

export function forNewSet(id: string, set: NewSet): NewSet {
  if (isCarry(id)) return { ...set, reps: null };
  if (isAssisted(id) && set.weight_value !== null && set.weight_value > 0)
    return { ...set, weight_value: -set.weight_value };
  return set;
}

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
    ...(s.duration_sec == null ? {} : { duration_sec: s.duration_sec }),
    ...(s.distance_m == null ? {} : { distance_m: s.distance_m }),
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
      ...(last.duration_sec == null ? {} : { duration_sec: last.duration_sec }),
      ...(last.distance_m == null ? {} : { distance_m: last.distance_m }),
      rir: last.rir,
    };
  }
  const prev = previous[existing.length];
  return prev !== undefined ? fromPrevious(prev) : empty(currentUnit);
}

/**
 * Sets for a routine exercise: last time's warm-ups, then exactly
 * `targetSets` sets — last time's i-th non-warm-up set, else a copy of the
 * set just created, else an empty working set with the routine's reps.
 */
export function routineSetsFor(
  previous: readonly WorkoutSet[],
  targetSets: number,
  reps: number | null,
  unit: WeightUnit,
): NewSet[] {
  const warmups = previous.filter((s) => s.set_type === "warmup");
  const others = previous.filter((s) => s.set_type !== "warmup");
  const out: NewSet[] = [];
  for (let i = 0; i < targetSets; i++) {
    const source = others[i];
    const last = out[out.length - 1];
    out.push(
      source !== undefined
        ? fromPrevious(source)
        : last !== undefined
          ? { ...last }
          : { ...empty(unit), reps },
    );
  }
  return [...warmups.map(fromPrevious), ...out];
}

/** A past workout's done sets (warm-ups too), in order; none done → one empty set. */
export function copiedSetsFor(
  sets: readonly WorkoutSet[],
  unit: WeightUnit,
): NewSet[] {
  const done = sets.filter((s) => s.completed_at !== null).map(fromPrevious);
  return done.length > 0 ? done : [empty(unit)];
}
