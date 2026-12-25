import { setE1rmKg, type E1rmFormula } from "./e1rm.ts";
import type { ExerciseKind } from "./exercise-kind.ts";
import { countsForStats, type StatsSet } from "./stats-set.ts";
import { toKg } from "./units.ts";

export type PrType = "max_weight" | "max_e1rm" | "max_added_load" | "max_reps";

/** One workout's sets for a single exercise, in position order. */
export type PrSession = {
  workoutId: string;
  startedAt: string;
  sets: readonly StatsSet[];
};

/** value/previous are kg for weight, e1RM and added load; a rep count for max_reps. */
export type PrEvent = {
  type: PrType;
  workoutId: string;
  setId: string;
  value: number;
  previous: number;
};

/** Absorbs float noise from kg/lb conversion when comparing weights. */
export const PR_EPSILON = 1e-9;

type Metric = (s: StatsSet, formula: E1rmFormula) => number | null;

const METRICS: Record<PrType, Metric> = {
  max_weight: (s) =>
    s.weight_value === null ? null : toKg(s.weight_value, s.weight_unit),
  max_e1rm: (s, formula) => setE1rmKg(s, "weighted", formula),
  max_added_load: (s) => toKg(s.weight_value ?? 0, s.weight_unit),
  max_reps: (s) => s.reps,
};

const TYPES_BY_KIND: Record<ExerciseKind, readonly PrType[]> = {
  weighted: ["max_weight", "max_e1rm"],
  bodyweight: ["max_added_load", "max_reps"],
};

/**
 * PRs over an exercise's history. The first session with a qualifying set is
 * the baseline; after that, a session sets a PR of a type when its best set
 * strictly beats every earlier session. Pure: recompute after edits/deletes.
 */
function chronological(sessions: readonly PrSession[]): PrSession[] {
  return sessions
    .map((session) => {
      const time = Date.parse(session.startedAt);
      if (Number.isNaN(time)) {
        throw new RangeError(
          `Invalid startedAt for workout ${session.workoutId}`,
        );
      }
      return { session, time };
    })
    .sort((a, b) => a.time - b.time)
    .map(({ session }) => session);
}

export function detectPrs(
  sessions: readonly PrSession[],
  kind: ExerciseKind,
  formula: E1rmFormula = "epley",
): PrEvent[] {
  const ordered = chronological(sessions);
  const types = TYPES_BY_KIND[kind];
  const best = new Map<PrType, number>();
  const events: PrEvent[] = [];

  for (const session of ordered) {
    const sets = session.sets.filter(countsForStats);
    for (const type of types) {
      const metric = METRICS[type];
      let top: { set: StatsSet; value: number } | null = null;
      for (const set of sets) {
        const value = metric(set, formula);
        if (value !== null && (top === null || value > top.value + PR_EPSILON))
          top = { set, value };
      }
      if (top === null) continue;

      const previous = best.get(type);
      if (previous === undefined) {
        best.set(type, top.value);
      } else if (top.value > previous + PR_EPSILON) {
        events.push({
          type,
          workoutId: session.workoutId,
          setId: top.set.id,
          value: top.value,
          previous,
        });
        best.set(type, top.value);
      }
    }
  }
  return events;
}

/**
 * Every set that beat the record standing when it was done: earlier sessions
 * plus earlier sets of its own session, for any of the kind's PR types. The
 * first session with a value for a type is that type's baseline (no stars).
 */
export function prSetIds(
  sessions: readonly PrSession[],
  kind: ExerciseKind,
  formula: E1rmFormula = "epley",
): Set<string> {
  const types = TYPES_BY_KIND[kind];
  const best = new Map<PrType, number>();
  const ids = new Set<string>();
  for (const session of chronological(sessions)) {
    // Types first seen in this session: baseline, no stars for them here.
    const baseline = new Set(types.filter((type) => !best.has(type)));
    for (const set of session.sets.filter(countsForStats)) {
      for (const type of types) {
        const value = METRICS[type](set, formula);
        if (value === null) continue;
        const previous = best.get(type);
        if (previous === undefined || value > previous + PR_EPSILON) {
          if (previous !== undefined && !baseline.has(type)) ids.add(set.id);
          best.set(type, value);
        }
      }
    }
  }
  return ids;
}

/** PR events of one set, merged: "best weight and estimated 1RM" is one record. */
export type PrRecord = {
  setId: string;
  workoutId: string;
  types: PrType[];
  events: PrEvent[];
};

export function mergePrRecords(events: readonly PrEvent[]): PrRecord[] {
  const bySet = new Map<string, PrRecord>();
  for (const event of events) {
    let record = bySet.get(event.setId);
    if (record === undefined) {
      record = {
        setId: event.setId,
        workoutId: event.workoutId,
        types: [],
        events: [],
      };
      bySet.set(event.setId, record);
    }
    record.types.push(event.type);
    record.events.push(event);
  }
  return [...bySet.values()];
}

/** Heaviest load at each exact rep count. Ties keep the first workout. */
export function recordsByReps(
  sessions: readonly PrSession[],
  kind: ExerciseKind,
) {
  const best = new Map<
    number,
    { reps: number; value: number; workoutId: string }
  >();
  for (const { sets, workoutId } of chronological(sessions)) {
    for (const set of sets) {
      const reps = set.reps;
      if (!countsForStats(set) || reps === null || set.duration_sec != null)
        continue;
      if (kind === "weighted" && set.weight_value === null) continue;
      const value = toKg(set.weight_value ?? 0, set.weight_unit);
      const previous = best.get(reps);
      if (!previous || value > previous.value + PR_EPSILON)
        best.set(reps, { reps, value, workoutId });
    }
  }
  return [...best.values()].sort((a, b) => a.reps - b.reps);
}
