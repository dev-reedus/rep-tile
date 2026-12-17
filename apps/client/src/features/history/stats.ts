import {
  countsForStats,
  detectPrs,
  exerciseKindOf,
  mergePrRecords,
  prSetIds,
  sessionVolumeKg,
  type Exercise,
  type Muscle,
  type PrEvent,
  type PrRecord,
  type PrSession,
  type Workout,
  type WorkoutSet,
} from "@reptile/shared";

/** Live sets of one workout exercise, in position order. */
export type SummaryExercise = { exercise: Exercise; sets: WorkoutSet[] };

export type WorkoutSummary = {
  durationMs: number;
  setsDone: number;
  volumeKg: number;
  records: PrRecord[];
  prSetIds: Set<string>;
  muscles: { primary: Muscle[]; secondary: Muscle[] };
};

/** Everything the summary and History show, computed from the sets. */
export function summarizeWorkout(
  workout: Workout,
  exercises: readonly SummaryExercise[],
  histories: ReadonlyMap<string, readonly PrSession[]>,
  /** Records worked out elsewhere (History list); stars are then skipped. */
  precomputed?: { records: PrRecord[] },
): WorkoutSummary {
  const allSets = exercises.flatMap((e) => e.sets);
  const ownSetIds = new Set(allSets.map((s) => s.id));

  const records: PrRecord[] = [];
  const stars = new Set<string>();
  const seen = new Set<string>();
  if (precomputed !== undefined) records.push(...precomputed.records);
  for (const { exercise } of precomputed === undefined ? exercises : []) {
    if (seen.has(exercise.id)) continue;
    seen.add(exercise.id);
    const history = histories.get(exercise.id) ?? [];
    const kind = exerciseKindOf(exercise.equipment);
    records.push(
      ...mergePrRecords(
        detectPrs(history, kind).filter((e) => e.workoutId === workout.id),
      ),
    );
    for (const id of prSetIds(history, kind)) {
      if (ownSetIds.has(id)) stars.add(id);
    }
  }

  const primary: Muscle[] = [];
  const secondary: Muscle[] = [];
  const countsForSummary = (s: WorkoutSet) =>
    countsForStats(s) ||
    (s.deleted_at === null &&
      s.completed_at !== null &&
      s.set_type !== "warmup" &&
      (s.duration_sec ?? 0) > 0);
  const trained = exercises.filter((e) => e.sets.some(countsForSummary));
  for (const { exercise } of trained) {
    for (const m of exercise.primary_muscles)
      if (!primary.includes(m)) primary.push(m);
  }
  for (const { exercise } of trained) {
    for (const m of exercise.secondary_muscles)
      if (!primary.includes(m) && !secondary.includes(m)) secondary.push(m);
  }

  return {
    durationMs:
      workout.ended_at === null
        ? 0
        : Date.parse(workout.ended_at) - Date.parse(workout.started_at),
    setsDone: allSets.filter(countsForSummary).length,
    volumeKg: sessionVolumeKg(allSets),
    records,
    prSetIds: stars,
    muscles: { primary, secondary },
  };
}

/** Every workout's records in one pass over each exercise's history. */
export function recordsByWorkout(
  histories: ReadonlyMap<string, readonly PrSession[]>,
  kinds: ReadonlyMap<string, Exercise>,
): Map<string, PrRecord[]> {
  const out = new Map<string, PrRecord[]>();
  for (const [exerciseId, history] of histories) {
    const exercise = kinds.get(exerciseId);
    if (exercise === undefined) continue;
    const byWorkout = new Map<string, PrEvent[]>();
    for (const e of detectPrs(history, exerciseKindOf(exercise.equipment))) {
      const list = byWorkout.get(e.workoutId) ?? [];
      list.push(e);
      byWorkout.set(e.workoutId, list);
    }
    for (const [workoutId, events] of byWorkout) {
      const list = out.get(workoutId) ?? [];
      list.push(...mergePrRecords(events));
      out.set(workoutId, list);
    }
  }
  return out;
}
