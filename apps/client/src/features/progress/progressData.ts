import {
  countsForStats,
  detectPrs,
  sessionVolumeKg,
  setE1rmKg,
  toKg,
  type ExerciseKind,
  type PrType,
  type StatsSet,
  PR_EPSILON,
} from "@reptile/shared";

export type Metric = "e1rm" | "topSet" | "volume" | "reps" | "addedLoad";

/** One workout's done sets of the exercise (the in-progress one included). */
export type ProgressSession = {
  workoutId: string;
  startedAt: string;
  localDate: string;
  inProgress: boolean;
  sets: StatsSet[];
};

/** value: kg for weight metrics, a count for reps. */
export type Point = {
  workoutId: string;
  startedAt: string;
  localDate: string;
  value: number;
};

export type RecordRow = {
  type: PrType;
  value: number;
  /** What it beat; null for a first value never beaten yet. */
  previous: number | null;
  workoutId: string;
  localDate: string;
  /** The set that holds the record (for "100 kg × 5"). */
  setId: string;
};

type Best = { value: number; setId: string } | null;

/** The best value of a metric among a session's counting sets. */
function best(
  sets: readonly StatsSet[],
  value: (s: StatsSet) => number | null,
): Best {
  let top: Best = null;
  for (const s of sets) {
    if (!countsForStats(s)) continue;
    const v = value(s);
    if (v !== null && (top === null || v > top.value + PR_EPSILON))
      top = { value: v, setId: s.id };
  }
  return top;
}

// Same rules as detectPrs's metrics, so records and points agree.
const BEST: Record<
  Exclude<Metric, "volume">,
  (s: StatsSet) => number | null
> = {
  e1rm: (s) => setE1rmKg(s, "weighted"),
  topSet: (s) =>
    s.weight_value === null ? null : toKg(s.weight_value, s.weight_unit),
  reps: (s) => s.reps,
  addedLoad: (s) => toKg(s.weight_value ?? 0, s.weight_unit),
};

const METRIC_OF: Record<PrType, Exclude<Metric, "volume">> = {
  max_e1rm: "e1rm",
  max_weight: "topSet",
  max_reps: "reps",
  max_added_load: "addedLoad",
};

const TYPES: Record<ExerciseKind, readonly PrType[]> = {
  weighted: ["max_weight", "max_e1rm"],
  bodyweight: ["max_reps", "max_added_load"],
};

const oldestFirst = (sessions: readonly ProgressSession[]) =>
  [...sessions].sort(
    (a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt),
  );

/** True when some counting set carries extra weight or assistance. */
export function usesAddedLoad(sessions: readonly ProgressSession[]): boolean {
  return sessions.some((s) =>
    s.sets.some(
      (set) =>
        countsForStats(set) &&
        set.weight_value !== null &&
        set.weight_value !== 0,
    ),
  );
}

export function metricsFor(
  kind: ExerciseKind,
  sessions: readonly ProgressSession[],
): Metric[] {
  if (kind === "weighted") return ["e1rm", "topSet", "volume"];
  return usesAddedLoad(sessions) ? ["reps", "addedLoad"] : ["reps"];
}

function sessionValue(metric: Metric, s: ProgressSession): Best {
  if (metric === "volume") {
    if (!s.sets.some(countsForStats)) return null;
    return { value: sessionVolumeKg(s.sets), setId: "" };
  }
  return best(s.sets, BEST[metric]);
}

/** One point per session that has a value for the metric, oldest first. */
export function points(
  metric: Metric,
  sessions: readonly ProgressSession[],
): Point[] {
  return oldestFirst(sessions).flatMap((s) => {
    const v = sessionValue(metric, s);
    return v === null
      ? []
      : [
          {
            workoutId: s.workoutId,
            startedAt: s.startedAt,
            localDate: s.localDate,
            value: v.value,
          },
        ];
  });
}

/** The standing record per type: the latest beat, else the first value. */
export function currentRecords(
  kind: ExerciseKind,
  sessions: readonly ProgressSession[],
): RecordRow[] {
  const ordered = oldestFirst(sessions);
  const events = detectPrs(ordered, kind);
  const byId = new Map(ordered.map((s) => [s.workoutId, s]));
  return TYPES[kind].flatMap((type): RecordRow[] => {
    if (type === "max_added_load" && !usesAddedLoad(sessions)) return [];
    const last = events.filter((e) => e.type === type).at(-1);
    if (last !== undefined) {
      return [
        {
          type,
          value: last.value,
          previous: last.previous,
          workoutId: last.workoutId,
          localDate: byId.get(last.workoutId)?.localDate ?? "",
          setId: last.setId,
        },
      ];
    }
    for (const s of ordered) {
      const v = best(s.sets, BEST[METRIC_OF[type]]);
      if (v !== null)
        return [
          {
            type,
            value: v.value,
            previous: null,
            workoutId: s.workoutId,
            localDate: s.localDate,
            setId: v.setId,
          },
        ];
    }
    return [];
  });
}

/** Every record beaten, newest first. */
export function recordHistory(
  kind: ExerciseKind,
  sessions: readonly ProgressSession[],
): RecordRow[] {
  const ordered = oldestFirst(sessions);
  const byId = new Map(ordered.map((s) => [s.workoutId, s]));
  const hideAdded = !usesAddedLoad(sessions);
  const order = new Map(ordered.map((s, i) => [s.workoutId, i]));
  return (
    detectPrs(ordered, kind)
      .filter((e) => !(hideAdded && e.type === "max_added_load"))
      .map((e) => ({
        type: e.type,
        value: e.value,
        previous: e.previous,
        workoutId: e.workoutId,
        localDate: byId.get(e.workoutId)?.localDate ?? "",
        setId: e.setId,
      }))
      // Newest session first; a session's records keep their type order.
      .map((row, i) => ({ row, i, at: order.get(row.workoutId) ?? 0 }))
      .sort((a, b) => b.at - a.at || a.i - b.i)
      .map(({ row }) => row)
  );
}
