import {
  countsForStats,
  detectPrs,
  exerciseKindOf,
  mergePrRecords,
  prSetIds,
  sessionVolumeKg,
  type Exercise,
  type Muscle,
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
): WorkoutSummary {
  const allSets = exercises.flatMap((e) => e.sets);
  const ownSetIds = new Set(allSets.map((s) => s.id));

  const records: PrRecord[] = [];
  const stars = new Set<string>();
  const seen = new Set<string>();
  for (const { exercise } of exercises) {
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
  const trained = exercises.filter((e) => e.sets.some(countsForStats));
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
    setsDone: allSets.filter(countsForStats).length,
    volumeKg: sessionVolumeKg(allSets),
    records,
    prSetIds: stars,
    muscles: { primary, secondary },
  };
}
