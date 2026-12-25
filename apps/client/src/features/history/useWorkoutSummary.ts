import {
  workoutTotals,
  type PrSession,
  type WeightUnit,
  type Workout,
} from "@reptile/shared";
import type { DbContext } from "../../db/context.ts";
import {
  getExerciseHistory,
  getWorkoutDetail,
  previousRoutineWorkout,
} from "../../db/queries.ts";
import { useDbQuery, type DbQueryResult } from "../../db/react/hooks.ts";
import { getRow } from "../../db/repository.ts";
import { getSetting } from "../../db/settings.ts";
import {
  summarizeWorkout,
  type SummaryExercise,
  type WorkoutSummary,
} from "./stats.ts";

/** An exercise of the workout with that session's note. */
export type SummaryLine = SummaryExercise & {
  note: string | null;
  id: string;
  group_id: string | null;
};

export type WorkoutSummaryData = {
  workout: Workout;
  exercises: SummaryLine[];
  summary: WorkoutSummary;
  previous: ({ workout: Workout } & ReturnType<typeof workoutTotals>) | null;
  unit: WeightUnit;
};

export async function weightUnit(ctx: DbContext): Promise<WeightUnit> {
  return (await getSetting(ctx, "weight_unit")) === "lb" ? "lb" : "kg";
}

/** A finished workout with its stats; null when missing, deleted or still in progress. */
export async function loadWorkoutSummary(
  ctx: DbContext,
  workoutId: string,
): Promise<WorkoutSummaryData | null> {
  const detail = await getWorkoutDetail(ctx, workoutId);
  if (detail === null || detail.workout.ended_at === null) return null;
  const exercises: SummaryLine[] = [];
  const histories = new Map<string, PrSession[]>();
  for (const { workoutExercise, sets } of detail.exercises) {
    // Deleted exercises keep their logged sets.
    const exercise = await getRow(
      ctx,
      "exercises",
      workoutExercise.exercise_id,
      { includeDeleted: true },
    );
    if (exercise === null) continue;
    exercises.push({
      exercise,
      sets,
      note: workoutExercise.notes,
      id: workoutExercise.id,
      group_id: workoutExercise.group_id,
    });
    if (!histories.has(exercise.id))
      histories.set(exercise.id, await getExerciseHistory(ctx, exercise.id));
  }
  const prior = await previousRoutineWorkout(ctx, detail.workout);
  return {
    previous: prior
      ? {
          workout: prior.workout,
          ...workoutTotals(
            prior.workout,
            prior.exercises.flatMap((e) => e.sets),
          ),
        }
      : null,
    workout: detail.workout,
    exercises,
    summary: summarizeWorkout(detail.workout, exercises, histories),
    unit: await weightUnit(ctx),
  };
}

export function useWorkoutSummary(
  workoutId: string,
): DbQueryResult<WorkoutSummaryData | null> {
  return useDbQuery((ctx) => loadWorkoutSummary(ctx, workoutId), [workoutId]);
}
