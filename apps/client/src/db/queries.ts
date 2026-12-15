import type { PrSession } from "@reptile/shared";
import { decodeRow, decodeRows } from "./codec.ts";
import type { DbContext } from "./context.ts";
import { NotFoundError } from "./errors.ts";
import { getRow, listRows, type RowOf } from "./repository.ts";
import { TABLES } from "./tables.ts";

type Workout = RowOf<"workouts">;
type WorkoutExercise = RowOf<"workout_exercises">;
type WorkoutSet = RowOf<"sets">;

export type WorkoutDetail = {
  workout: Workout;
  exercises: { workoutExercise: WorkoutExercise; sets: WorkoutSet[] }[];
};

/** The workout in progress (ended_at null), or null. Latest if several. */
export async function getActiveWorkout(
  ctx: DbContext,
): Promise<Workout | null> {
  const rows = await ctx.db.all(
    `SELECT * FROM workouts WHERE ended_at IS NULL AND deleted_at IS NULL
     ORDER BY started_at DESC, id DESC LIMIT 1`,
  );
  const raw = rows[0];
  return raw === undefined
    ? null
    : (decodeRow(TABLES.workouts, raw) as Workout);
}

export async function getWorkoutDetail(
  ctx: DbContext,
  workoutId: string,
): Promise<WorkoutDetail | null> {
  const workout = await getRow(ctx, "workouts", workoutId);
  if (workout === null) return null;
  const wes = await listRows(ctx, "workout_exercises", {
    where: { workout_id: workoutId },
  });
  const exercises = [];
  for (const workoutExercise of wes) {
    const sets = await listRows(ctx, "sets", {
      where: { workout_exercise_id: workoutExercise.id },
    });
    exercises.push({ workoutExercise, sets });
  }
  return { workout, exercises };
}

// A set counts only if it, its workout exercise and its workout are all live.
const LIVE_SET_JOIN = `
  FROM sets s
  JOIN workout_exercises we ON we.id = s.workout_exercise_id AND we.deleted_at IS NULL
  JOIN workouts w ON w.id = we.workout_id AND w.deleted_at IS NULL
  WHERE s.deleted_at IS NULL AND we.exercise_id = ?`;

/**
 * Sets of `exerciseId` from the most recent finished workout that started
 * before the current one and has a completed set of it. Completed sets only,
 * warm-ups included, in exercise then set position order.
 */
export async function getPreviousPerformance(
  ctx: DbContext,
  exerciseId: string,
  currentWorkoutId: string,
): Promise<WorkoutSet[]> {
  const current = await getRow(ctx, "workouts", currentWorkoutId);
  if (current === null)
    throw new NotFoundError(`workouts ${currentWorkoutId} not found`);

  const previous = await ctx.db.all<{ id: string }>(
    `SELECT w.id ${LIVE_SET_JOIN}
       AND s.completed_at IS NOT NULL
       AND w.ended_at IS NOT NULL AND w.started_at < ? AND w.id <> ?
     ORDER BY w.started_at DESC, w.id DESC LIMIT 1`,
    [exerciseId, current.started_at, current.id],
  );
  const workoutId = previous[0]?.id;
  if (workoutId === undefined) return [];

  const rows = await ctx.db.all(
    `SELECT s.* ${LIVE_SET_JOIN}
       AND s.completed_at IS NOT NULL AND w.id = ?
     ORDER BY we.position, we.id, s.position, s.id`,
    [exerciseId, workoutId],
  );
  return decodeRows(TABLES.sets, rows, ctx.onInvalidRow) as WorkoutSet[];
}

/**
 * The exercise's history as PR sessions: one per workout (in-progress
 * included), oldest first. Sets are unfiltered beyond deletion; detectPrs
 * applies the stats rules.
 */
export async function getExerciseHistory(
  ctx: DbContext,
  exerciseId: string,
): Promise<PrSession[]> {
  const rows = await ctx.db.all(
    `SELECT s.*, w.id AS session_workout_id, w.started_at AS session_started_at ${LIVE_SET_JOIN}
     ORDER BY w.started_at, w.id, we.position, we.id, s.position, s.id`,
    [exerciseId],
  );

  const sessions: {
    workoutId: string;
    startedAt: string;
    sets: WorkoutSet[];
  }[] = [];
  for (const raw of rows) {
    const workoutId = String(raw.session_workout_id);
    let last = sessions[sessions.length - 1];
    if (last?.workoutId !== workoutId) {
      last = { workoutId, startedAt: String(raw.session_started_at), sets: [] };
      sessions.push(last);
    }
    const [set] = decodeRows(
      TABLES.sets,
      [raw],
      ctx.onInvalidRow,
    ) as WorkoutSet[];
    if (set !== undefined) last.sets.push(set);
  }
  return sessions.filter((session) => session.sets.length > 0);
}

/** Every live exercise (library and custom), unsorted: the UI sorts by display name. */
export function listExercises(ctx: DbContext): Promise<RowOf<"exercises">[]> {
  return listRows(ctx, "exercises");
}
