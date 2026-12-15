import type { Exercise, Workout } from "@reptile/shared";
import type { DbContext } from "../../db/context.ts";
import {
  getAllExerciseHistories,
  getWorkoutsDetail,
  listFinishedWorkouts,
} from "../../db/queries.ts";
import { useDbQuery } from "../../db/react/hooks.ts";
import { listRows } from "../../db/repository.ts";
import {
  recordsByWorkout,
  summarizeWorkout,
  type SummaryExercise,
  type WorkoutSummary,
} from "./stats.ts";
import { weightUnit } from "./useWorkoutSummary.ts";
import type { WeightUnit } from "@reptile/shared";

export type HistoryRowData = {
  workout: Workout;
  /** In workout order; the row shows their display names. */
  exercises: Exercise[];
  summary: WorkoutSummary;
};

export type HistoryList = {
  rows: HistoryRowData[];
  hasMore: boolean;
  unit: WeightUnit;
};

export async function loadHistory(
  ctx: DbContext,
  limit: number,
): Promise<HistoryList> {
  const workouts = await listFinishedWorkouts(ctx, {
    limit: limit + 1,
    offset: 0,
  });
  const page = workouts.slice(0, limit);
  const details = await getWorkoutsDetail(
    ctx,
    page.map((w) => w.id),
  );
  // Deleted exercises keep their logged sets.
  const all = await listRows(ctx, "exercises", { includeDeleted: true });
  const byId = new Map(all.map((e) => [e.id, e]));
  // One pass over every set gives each workout's PRs.
  const histories = await getAllExerciseHistories(ctx);
  const records = recordsByWorkout(histories, byId);
  const rows = details.map(({ workout, exercises }) => {
    const items: SummaryExercise[] = exercises.flatMap(
      ({ workoutExercise, sets }) => {
        const exercise = byId.get(workoutExercise.exercise_id);
        return exercise === undefined ? [] : [{ exercise, sets }];
      },
    );
    return {
      workout,
      exercises: items.map((i) => i.exercise),
      summary: summarizeWorkout(workout, items, histories, {
        records: records.get(workout.id) ?? [],
      }),
    };
  });
  return {
    rows,
    hasMore: workouts.length > limit,
    unit: await weightUnit(ctx),
  };
}

/** Finished workouts, newest first: `pages` × `pageSize` of them. */
export function useHistoryList(pages: number, pageSize = 30) {
  return useDbQuery(
    (ctx) => loadHistory(ctx, pageSize * pages),
    [pageSize, pages],
  );
}
