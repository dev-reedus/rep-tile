import {
  bodyAreas,
  workoutTotals,
  type BodyArea,
  type PrRecord,
  type WeightUnit,
  type Workout,
} from "@reptile/shared";
import {
  monthRange,
  type DayMark,
  type IsoDay,
  type YearMonth,
} from "../../components/calendar.ts";
import type { DbContext } from "../../db/context.ts";
import { finishedWorkouts, getAllExerciseHistories } from "../../db/queries.ts";
import { useDbQuery } from "../../db/react/hooks.ts";
import { listRows } from "../../db/repository.ts";
import { dayMarks } from "../workout/copyQueries.ts";
import {
  recordsByWorkout,
  trainedMuscles,
  type SummaryExercise,
  type WorkoutSummary,
} from "./stats.ts";
import { weightUnit } from "./useWorkoutSummary.ts";

export type HistoryRowData = {
  workout: Workout;
  /** In workout order, with their completed sets. */
  exercises: SummaryExercise[];
  muscles: WorkoutSummary["muscles"];
  totals: ReturnType<typeof workoutTotals>;
  /** Most sets first. */
  areas: BodyArea[];
};

export type HistoryMonth = {
  /** Newest first. */
  rows: HistoryRowData[];
  days: Map<IsoDay, DayMark>;
  unit: WeightUnit;
};

export async function loadHistoryMonth(
  ctx: DbContext,
  month: YearMonth,
): Promise<HistoryMonth> {
  const { start, end } = monthRange(month);
  const workouts = await finishedWorkouts(ctx, start, end);
  return {
    rows: workouts.map(({ workout, exercises }) => ({
      workout,
      exercises: exercises.map(({ exercise, sets }) => ({
        exercise,
        sets: sets.filter((s) => s.completed_at !== null),
      })),
      muscles: trainedMuscles(exercises),
      totals: workoutTotals(
        workout,
        exercises.flatMap((e) => e.sets),
      ),
      areas: bodyAreas(exercises),
    })),
    days: dayMarks(workouts),
    unit: await weightUnit(ctx),
  };
}

/** Every workout's records: one pass over each exercise's whole history. */
export async function loadRecords(
  ctx: DbContext,
): Promise<Map<string, PrRecord[]>> {
  // Deleted exercises keep their logged sets.
  const all = await listRows(ctx, "exercises", { includeDeleted: true });
  return recordsByWorkout(
    await getAllExerciseHistories(ctx),
    new Map(all.map((e) => [e.id, e])),
  );
}

/** One month of History. Records don't depend on it, so paging stays cheap. */
export function useHistoryMonth(month: YearMonth) {
  const { data } = useDbQuery(
    (ctx) => loadHistoryMonth(ctx, month),
    [month.year, month.month],
  );
  const { data: records } = useDbQuery(loadRecords, []);
  return data === undefined || records === undefined
    ? undefined
    : { ...data, records };
}
