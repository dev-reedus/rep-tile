import type { Exercise, Workout, WorkoutSet } from "@reptile/shared";
import type { IsoDay, YearMonth } from "../../components/calendar.ts";
import { decodeRows } from "../../db/codec.ts";
import type { DbContext } from "../../db/context.ts";
import { getWorkoutsDetail } from "../../db/queries.ts";
import { getRow } from "../../db/repository.ts";
import { TABLES } from "../../db/tables.ts";

/** Finished, live workouts only: the ones that can be copied. */
const COPYABLE = "ended_at IS NOT NULL AND deleted_at IS NULL";

const pad = (n: number) => String(n).padStart(2, "0");

/** Workouts per `local_date` in the month (days without one are absent). */
export async function workoutDaysInMonth(
  ctx: DbContext,
  ym: YearMonth,
): Promise<Map<IsoDay, number>> {
  const rows = await ctx.db.all<{ day: string; n: number }>(
    `SELECT local_date AS day, COUNT(*) AS n FROM workouts
     WHERE ${COPYABLE} AND local_date LIKE ?
     GROUP BY local_date ORDER BY local_date`,
    [`${String(ym.year)}-${pad(ym.month)}-%`],
  );
  return new Map(rows.map((r) => [r.day, r.n]));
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
