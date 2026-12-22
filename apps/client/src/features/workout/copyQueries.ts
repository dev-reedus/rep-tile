import {
  bodyAreas,
  type Exercise,
  type Workout,
  type WorkoutSet,
} from "@reptile/shared";
import {
  monthRange,
  type DayMark,
  type IsoDay,
  type YearMonth,
} from "../../components/calendar.ts";
import { decodeRows } from "../../db/codec.ts";
import type { DbContext } from "../../db/context.ts";
import {
  finishedWorkouts,
  getWorkoutsDetail,
  type FinishedWorkout,
} from "../../db/queries.ts";
import { getRow } from "../../db/repository.ts";
import { TABLES } from "../../db/tables.ts";

/** Finished, live workouts only: the ones that can be copied. */
const COPYABLE = "ended_at IS NOT NULL AND deleted_at IS NULL";

/** Each trained day: how many workouts, and the areas trained across all of them. */
export function dayMarks(
  /** Newest first, as `finishedWorkouts` returns them. */
  workouts: readonly FinishedWorkout[],
): Map<IsoDay, DayMark> {
  const byDay = new Map<IsoDay, FinishedWorkout[]>();
  for (const w of [...workouts].reverse()) {
    const list = byDay.get(w.workout.local_date) ?? [];
    list.push(w);
    byDay.set(w.workout.local_date, list);
  }
  return new Map(
    [...byDay].map(([day, list]) => [
      day,
      {
        count: list.length,
        areas: bodyAreas(list.flatMap((w) => w.exercises)),
      },
    ]),
  );
}

/** The month's trained days (days without a workout are absent). */
export async function workoutDaysInMonth(
  ctx: DbContext,
  ym: YearMonth,
): Promise<Map<IsoDay, DayMark>> {
  const { start, end } = monthRange(ym);
  return dayMarks(await finishedWorkouts(ctx, start, end));
}

/** The day's workouts, earliest first. */
export async function workoutsOnDay(
  ctx: DbContext,
  day: IsoDay,
): Promise<Workout[]> {
  const rows = await ctx.db.all(
    `SELECT * FROM workouts WHERE ${COPYABLE} AND local_date = ?
     ORDER BY started_at, id`,
    [day],
  );
  return decodeRows(TABLES.workouts, rows, ctx.onInvalidRow) as Workout[];
}

export async function firstAndLastWorkoutDay(
  ctx: DbContext,
): Promise<{ first: IsoDay; last: IsoDay } | null> {
  const rows = await ctx.db.all<{ first: string | null; last: string | null }>(
    `SELECT MIN(local_date) AS first, MAX(local_date) AS last FROM workouts
     WHERE ${COPYABLE}`,
  );
  const row = rows[0];
  return row?.first == null || row.last == null
    ? null
    : { first: row.first, last: row.last };
}

export type CopyPreview = {
  workout: Workout;
  lines: { exercise: Exercise; sets: WorkoutSet[] }[];
};

/** What a copy would bring: each live exercise with its done sets. */
export async function copyPreview(
  ctx: DbContext,
  workoutId: string,
): Promise<CopyPreview | null> {
  const [detail] = await getWorkoutsDetail(ctx, [workoutId]);
  if (detail === undefined) return null;
  const lines: CopyPreview["lines"] = [];
  for (const { workoutExercise, sets } of detail.exercises) {
    const exercise = await getRow(
      ctx,
      "exercises",
      workoutExercise.exercise_id,
    );
    if (exercise === null) continue;
    lines.push({
      exercise,
      sets: sets.filter((s) => s.completed_at !== null),
    });
  }
  return { workout: detail.workout, lines };
}
