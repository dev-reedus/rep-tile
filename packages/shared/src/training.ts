import type { Exercise, Muscle, Workout } from "./schemas.ts";
import { countsForStats, type StatsSet } from "./stats-set.ts";
import { sessionVolumeKg } from "./volume.ts";

export function countsForSummary(s: StatsSet) {
  return (
    countsForStats(s) ||
    (s.deleted_at === null &&
      s.completed_at !== null &&
      s.set_type !== "warmup" &&
      (s.duration_sec ?? 0) > 0)
  );
}

export function workoutTotals(
  workout: Pick<Workout, "started_at" | "ended_at">,
  sets: readonly StatsSet[],
) {
  return {
    durationMs:
      workout.ended_at === null
        ? 0
        : Date.parse(workout.ended_at) - Date.parse(workout.started_at),
    setsDone: sets.filter(countsForSummary).length,
    volumeKg: sessionVolumeKg(sets),
  };
}

export function muscleSets(
  entries: readonly {
    exercise: Pick<Exercise, "primary_muscles" | "secondary_muscles">;
    sets: readonly StatsSet[];
  }[],
) {
  const totals = new Map<Muscle, number>();
  for (const { exercise, sets } of entries) {
    const count = sets.filter(countsForSummary).length;
    if (!count) continue;
    const primary = new Set(exercise.primary_muscles);
    for (const m of primary) totals.set(m, (totals.get(m) ?? 0) + count);
    for (const m of new Set(exercise.secondary_muscles))
      if (!primary.has(m)) totals.set(m, (totals.get(m) ?? 0) + count / 2);
  }
  return totals;
}

export type TrainingPeriod = "week" | "month";
/** Inclusive start, exclusive end. UTC arithmetic keeps local calendar dates
 * independent of daylight saving and the device's current time zone. */
export function trainingPeriod(
  day: string,
  period: TrainingPeriod,
  offset = 0,
) {
  const date = new Date(day + "T00:00:00Z");
  const boundary = (n: number) => {
    const start = new Date(date);
    if (period === "month") start.setUTCMonth(date.getUTCMonth() + n, 1);
    else
      start.setUTCDate(
        date.getUTCDate() - ((date.getUTCDay() + 6) % 7) + 7 * n,
      );
    return start.toISOString().slice(0, 10);
  };
  return { start: boundary(offset), end: boundary(offset + 1) };
}

export function trainingFrequency(
  workouts: readonly {
    workout: Pick<Workout, "local_date">;
    exercises: Parameters<typeof muscleSets>[0];
  }[],
) {
  const days = new Set<string>();
  const byMuscle = new Map<Muscle, Set<string>>();
  for (const { workout, exercises } of workouts) {
    for (const muscle of muscleSets(exercises).keys()) {
      days.add(workout.local_date);
      const dates = byMuscle.get(muscle) ?? new Set<string>();
      dates.add(workout.local_date);
      byMuscle.set(muscle, dates);
    }
  }
  return {
    days: days.size,
    byMuscle: new Map([...byMuscle].map(([m, dates]) => [m, dates.size])),
  };
}
