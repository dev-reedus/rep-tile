import type {
  Exercise,
  WeightUnit,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from "@reptile/shared";
import type { DbContext } from "../../db/context.ts";
import { getPreviousPerformance, getWorkoutDetail } from "../../db/queries.ts";
import { useDbQuery, type DbQueryResult } from "../../db/react/hooks.ts";
import { getRow } from "../../db/repository.ts";
import { getSetting } from "../../db/settings.ts";
import { useState } from "react";

export type LoggedExercise = {
  workoutExercise: WorkoutExercise;
  exercise: Exercise;
  sets: WorkoutSet[];
  /** Done sets from the last finished workout with this exercise. */
  previous: WorkoutSet[];
  /** Unit for new empty sets and the "Last:" line. */
  unit: WeightUnit;
};

export type LoggedWorkout = { workout: Workout; exercises: LoggedExercise[] };

/**
 * Last time's sets per exercise for one workout. They come from earlier,
 * finished workouts, so they can't change while this one is open: load once.
 */
export type LoadCache = { previous: Map<string, WorkoutSet[]> };

export function createLoadCache(): LoadCache {
  return { previous: new Map() };
}

export async function loadLoggedWorkout(
  ctx: DbContext,
  workoutId: string,
  cache: LoadCache = createLoadCache(),
): Promise<LoggedWorkout | null> {
  const detail = await getWorkoutDetail(ctx, workoutId);
  if (detail === null) return null;
  const setting = await getSetting(ctx, "weight_unit");
  const fallback: WeightUnit = setting === "lb" ? "lb" : "kg";
  const exercises: LoggedExercise[] = [];
  for (const { workoutExercise, sets } of detail.exercises) {
    // Deleted exercises keep their workout rows: getRow with includeDeleted.
    const exercise = await getRow(
      ctx,
      "exercises",
      workoutExercise.exercise_id,
      {
        includeDeleted: true,
      },
    );
    if (exercise === null) continue;
    let previous = cache.previous.get(exercise.id);
    if (previous === undefined) {
      previous = await getPreviousPerformance(ctx, exercise.id, workoutId);
      cache.previous.set(exercise.id, previous);
    }
    exercises.push({
      workoutExercise,
      exercise,
      sets,
      previous,
      unit: exercise.unit_override ?? fallback,
    });
  }
  return { workout: detail.workout, exercises };
}

/** The active workout with everything the logging screen shows; refreshes on DB changes. */
export function useWorkoutDetail(
  workoutId: string,
): DbQueryResult<LoggedWorkout | null> {
  // A fresh cache per workout.
  const [cache, setCache] = useState(() => ({
    workoutId,
    cache: createLoadCache(),
  }));
  if (cache.workoutId !== workoutId) {
    setCache({ workoutId, cache: createLoadCache() });
  }
  return useDbQuery(
    (ctx) => loadLoggedWorkout(ctx, workoutId, cache.cache),
    [workoutId, cache],
  );
}
