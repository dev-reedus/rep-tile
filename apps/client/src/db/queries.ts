import {
  historicalAliases,
  historyIds,
  isAssisted,
} from "@reptile/exercise-data";
import type { PrSession } from "@reptile/shared";
import { decodeRow, decodeRows } from "./codec.ts";
import type { DbContext } from "./context.ts";
import type { Row } from "./driver.ts";
import { NotFoundError } from "./errors.ts";
import { getRow, listRows, type RowOf } from "./repository.ts";
import { TABLES } from "./tables.ts";

type Exercise = RowOf<"exercises">;
type Workout = RowOf<"workouts">;
type WorkoutExercise = RowOf<"workout_exercises">;
type WorkoutSet = RowOf<"sets">;

// Shared by the all-history and shortcut aggregates. Bind IDs as query parameters.
export const historyBindings = Array.from(historicalAliases).flat();
export const historyExpression =
  "CASE we.exercise_id " +
  Array.from(historicalAliases, () => "WHEN ? THEN ?").join(" ") +
  " ELSE we.exercise_id END";

// Older machine logs stored the assistance amount as a positive weight.
function performanceSet(id: string, set: WorkoutSet): WorkoutSet {
  return set.weight_value !== null && set.weight_value > 0 && isAssisted(id)
    ? { ...set, weight_value: -set.weight_value }
    : set;
}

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
    exercises.push({
      workoutExercise,
      sets: sets.map((s) => performanceSet(workoutExercise.exercise_id, s)),
    });
  }
  return { workout, exercises };
}

// A set counts only if it, its workout exercise and its workout are all live.
const liveSetJoin = (id: string) => `
  FROM sets s
  JOIN workout_exercises we ON we.id = s.workout_exercise_id AND we.deleted_at IS NULL
  JOIN workouts w ON w.id = we.workout_id AND w.deleted_at IS NULL
  WHERE s.deleted_at IS NULL AND we.exercise_id IN (${historyIds(id)
    .map(() => "?")
    .join(",")})`;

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
    `SELECT w.id ${liveSetJoin(exerciseId)}
       AND s.completed_at IS NOT NULL
       AND w.ended_at IS NOT NULL AND w.started_at < ? AND w.id <> ?
     ORDER BY w.started_at DESC, w.id DESC LIMIT 1`,
    [...historyIds(exerciseId), current.started_at, current.id],
  );
  const workoutId = previous[0]?.id;
  if (workoutId === undefined) return [];

  const rows = await ctx.db.all(
    `SELECT s.* ${liveSetJoin(exerciseId)}
       AND s.completed_at IS NOT NULL AND w.id = ?
     ORDER BY we.position, we.id, s.position, s.id`,
    [...historyIds(exerciseId), workoutId],
  );
  return (decodeRows(TABLES.sets, rows, ctx.onInvalidRow) as WorkoutSet[]).map(
    (s) => performanceSet(exerciseId, s),
  );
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
    `SELECT s.*, w.id AS session_workout_id, w.started_at AS session_started_at ${liveSetJoin(exerciseId)}
     ORDER BY w.started_at, w.id, we.position, we.id, s.position, s.id`,
    [...historyIds(exerciseId)],
  );
  return groupSessions(ctx, rows, exerciseId);
}

/** getExerciseHistory for every exercise at once, in one query. */
export async function getAllExerciseHistories(
  ctx: DbContext,
): Promise<Map<string, PrSession[]>> {
  const rows = await ctx.db.all(
    `SELECT s.*, ${historyExpression} AS session_exercise_id,
            w.id AS session_workout_id, w.started_at AS session_started_at
       FROM sets s
       JOIN workout_exercises we ON we.id = s.workout_exercise_id AND we.deleted_at IS NULL
       JOIN workouts w ON w.id = we.workout_id AND w.deleted_at IS NULL
      WHERE s.deleted_at IS NULL
      ORDER BY session_exercise_id, w.started_at, w.id, we.position, we.id, s.position, s.id`,
    historyBindings,
  );
  const byExercise = new Map<string, Row[]>();
  for (const raw of rows) {
    const id = String(raw.session_exercise_id);
    let list = byExercise.get(id);
    if (list === undefined) {
      list = [];
      byExercise.set(id, list);
    }
    list.push(raw);
  }
  const out = new Map<string, PrSession[]>();
  for (const [id, list] of byExercise) {
    const sessions = groupSessions(ctx, list, id);
    if (sessions.length > 0) out.set(id, sessions);
  }
  return out;
}

/** Rows ordered by workout (with session_* columns) → one session per workout. */
function groupSessions(
  ctx: DbContext,
  rows: readonly Row[],
  id: string,
): PrSession[] {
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
    if (set !== undefined) last.sets.push(performanceSet(id, set));
  }
  return sessions.filter((session) => session.sets.length > 0);
}

/**
 * Load rows in chunks to stay under SQLite’s 999 bound values.
 */
async function allIn(
  ctx: DbContext,
  table: "workouts" | "workout_exercises" | "sets" | "exercises",
  column: string,
  ids: readonly string[],
  orderBy: string,
): Promise<unknown[]> {
  const out: unknown[] = [];
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500);
    // A deleted exercise still describes the sets logged against it.
    const live = table === "exercises" ? "" : "deleted_at IS NULL AND ";
    const rows = await ctx.db.all(
      `SELECT * FROM ${table} WHERE ${live}${column} IN (${chunk.map(() => "?").join(", ")})${orderBy}`,
      chunk,
    );
    out.push(...decodeRows(TABLES[table], rows, ctx.onInvalidRow));
  }
  return out;
}

/** getWorkoutDetail for many workouts in few queries, in `ids` order; missing or deleted skipped. */
export async function getWorkoutsDetail(
  ctx: DbContext,
  ids: readonly string[],
): Promise<WorkoutDetail[]> {
  if (ids.length === 0) return [];
  const workouts = (await allIn(ctx, "workouts", "id", ids, "")) as Workout[];
  // A workout's exercises (and an exercise's sets) always land in one chunk,
  // so the per-chunk order is the order within each parent.
  const wes = (await allIn(
    ctx,
    "workout_exercises",
    "workout_id",
    ids,
    " ORDER BY position, id",
  )) as WorkoutExercise[];
  const sets = (await allIn(
    ctx,
    "sets",
    "workout_exercise_id",
    wes.map((we) => we.id),
    " ORDER BY position, id",
  )) as WorkoutSet[];
  const setsByWe = new Map<string, WorkoutSet[]>();
  for (const set of sets) {
    const list = setsByWe.get(set.workout_exercise_id) ?? [];
    list.push(set);
    setsByWe.set(set.workout_exercise_id, list);
  }
  const byWorkout = new Map(
    workouts.map((workout) => [
      workout.id,
      { workout, exercises: [] as WorkoutDetail["exercises"] },
    ]),
  );
  for (const workoutExercise of wes) {
    byWorkout.get(workoutExercise.workout_id)?.exercises.push({
      workoutExercise,
      sets: (setsByWe.get(workoutExercise.id) ?? []).map((s) =>
        performanceSet(workoutExercise.exercise_id, s),
      ),
    });
  }
  return ids.flatMap((id) => {
    const detail = byWorkout.get(id);
    return detail === undefined ? [] : [detail];
  });
}

/** Every live exercise (library and custom), unsorted: the UI sorts by display name. */
export function listExercises(ctx: DbContext): Promise<RowOf<"exercises">[]> {
  return listRows(ctx, "exercises");
}

export async function previousRoutineWorkout(ctx: DbContext, workout: Workout) {
  if (!workout.routine_id) return null;
  const [previous] = await ctx.db.all<{ id: string }>(
    `SELECT id FROM workouts
     WHERE routine_id = ? AND started_at < ? AND ended_at IS NOT NULL AND deleted_at IS NULL
     ORDER BY started_at DESC, id DESC LIMIT 1`,
    [workout.routine_id, workout.started_at],
  );
  if (!previous) return null;
  const [detail] = await getWorkoutsDetail(ctx, [previous.id]);
  return detail ?? null;
}

export type FinishedWorkout = {
  workout: Workout;
  /** In workout order; deleted exercises keep their logged sets. */
  exercises: { exercise: Exercise; sets: WorkoutSet[] }[];
};

/** Finished workouts with a local date in [start, end), newest first. */
export async function finishedWorkouts(
  ctx: DbContext,
  start: string,
  end: string,
): Promise<FinishedWorkout[]> {
  const ids = await ctx.db.all<{ id: string }>(
    `SELECT id FROM workouts WHERE ended_at IS NOT NULL AND deleted_at IS NULL
      AND local_date >= ? AND local_date < ?
      ORDER BY started_at DESC, id DESC`,
    [start, end],
  );
  const details = await getWorkoutsDetail(
    ctx,
    ids.map((w) => w.id),
  );
  const exerciseIds = [
    ...new Set(
      details.flatMap((d) =>
        d.exercises.map((e) => e.workoutExercise.exercise_id),
      ),
    ),
  ];
  const exercises = (await allIn(
    ctx,
    "exercises",
    "id",
    exerciseIds,
    "",
  )) as Exercise[];
  const byId = new Map(exercises.map((e) => [e.id, e]));
  return details.map(({ workout, exercises }) => ({
    workout,
    exercises: exercises.flatMap(({ workoutExercise, sets }) => {
      const exercise = byId.get(workoutExercise.exercise_id);
      return exercise ? [{ exercise, sets }] : [];
    }),
  }));
}

/** Allocated SQLite pages including reusable space, excluding journal files. */
export async function diaryBytes(ctx: DbContext) {
  try {
    const [row] = await ctx.db.all<{ bytes: number }>(
      "SELECT page_count * page_size AS bytes FROM pragma_page_count, pragma_page_size",
    );
    return row?.bytes ?? null;
  } catch {
    // Some platform SQLite builds may not expose table-valued pragmas.
    return null;
  }
}
