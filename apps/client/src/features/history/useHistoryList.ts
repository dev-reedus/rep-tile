import type { Exercise, Workout } from "@reptile/shared";
import { useState } from "react";
import type { DbContext } from "../../db/context.ts";
import {
  getAllExerciseHistories,
  getWorkoutsDetail,
  listFinishedWorkouts,
} from "../../db/queries.ts";
import { useDbQuery } from "../../db/react/hooks.ts";
import { listRows } from "../../db/repository.ts";
import {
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
      summary: summarizeWorkout(workout, items, histories),
    };
  });
  return {
    rows,
    hasMore: workouts.length > limit,
    unit: await weightUnit(ctx),
  };
}

/** Finished workouts, newest first, `pageSize` more per showMore(). */
export function useHistoryList(pageSize = 30) {
  const [pages, setPages] = useState(1);
  const { data } = useDbQuery(
    (ctx) => loadHistory(ctx, pageSize * pages),
    [pageSize, pages],
  );
  return {
    data,
    showMore: () => {
      setPages((p) => p + 1);
    },
  };
}
