import { forNewSet } from "./prefill.ts";
import { exerciseKindFor } from "../exercises/tracking.ts";
import { timedMode } from "@reptile/exercise-data";
import { progressionSets, type Workout } from "@reptile/shared";
import type { DbContext } from "../../db/context.ts";
import { NotFoundError } from "../../db/errors.ts";
import {
  getActiveWorkout,
  getPreviousPerformance,
  previousRoutineWorkout,
} from "../../db/queries.ts";
import {
  getRow,
  insertRow,
  listRows,
  softDeleteRow,
} from "../../db/repository.ts";
import { withTransaction } from "../../db/transaction.ts";
import { getRoutineDetail, type RoutineDetail } from "../routines/queries.ts";
import { currentWeightUnit } from "./actions.ts";
import { copiedSetsFor, routineSetsFor, type NewSet } from "./prefill.ts";

/** YYYY-MM-DD of `now` in `timeZone`. */
export function localDate(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

type Origin = { routine_id: string | null; title: string | null };

/**
 * Runs `fill` on a new workout, or returns the active one untouched: only
 * one workout runs at a time.
 */
function startWorkout(
  ctx: DbContext,
  now: Date,
  timeZone: string,
  origin: (tx: DbContext) => Promise<Origin>,
  fill: (tx: DbContext, workout: Workout) => Promise<void>,
): Promise<Workout> {
  return withTransaction(ctx, async (tx) => {
    const active = await getActiveWorkout(tx);
    if (active !== null) return active;
    const workout = await insertRow(tx, "workouts", {
      started_at: tx.now(),
      ended_at: null,
      local_date: localDate(now, timeZone),
      timezone: timeZone,
      notes: null,
      ...(await origin(tx)),
    });
    await fill(tx, workout);
    return workout;
  });
}

async function addExerciseWithSets(
  tx: DbContext,
  workoutId: string,
  exerciseId: string,
  position: number,
  sets: readonly NewSet[],
  group_id: string | null,
) {
  const we = await insertRow(tx, "workout_exercises", {
    workout_id: workoutId,
    exercise_id: exerciseId,
    position,
    notes: null,
    group_id,
  });
  for (const [i, s] of sets.entries()) {
    await insertRow(tx, "sets", {
      workout_exercise_id: we.id,
      position: i,
      ...forNewSet(exerciseId, s),
      completed_at: null,
    });
  }
}

/** Starts a workout, or returns the active one: only one runs at a time. */
export function startEmptyWorkout(
  ctx: DbContext,
  now: Date,
  timeZone: string,
): Promise<Workout> {
  return startWorkout(
    ctx,
    now,
    timeZone,
    () => Promise.resolve({ routine_id: null, title: null }),
    () => Promise.resolve(),
  );
}

/**
 * A new workout filled from a routine (titled with its name), with sets
 * prefilled from each exercise's last session. Independent of the routine
 * from then on.
 */
export function startFromRoutine(
  ctx: DbContext,
  routineId: string,
  now: Date,
  timeZone: string,
): Promise<Workout> {
  let detail: RoutineDetail | null = null;
  return startWorkout(
    ctx,
    now,
    timeZone,
    async (tx) => {
      detail = await getRoutineDetail(tx, routineId);
      if (detail === null)
        throw new NotFoundError(`routines ${routineId} not found`);
      return { routine_id: detail.routine.id, title: detail.routine.name };
    },
    async (tx, workout) => {
      const items = detail?.items ?? [];
      const last = items.some((i) => i.row.progression_step)
        ? await previousRoutineWorkout(tx, workout)
        : null;
      const occurrences = new Map<string, number>();
      for (const [position, { row, exercise }] of items.entries()) {
        const occurrence = occurrences.get(exercise.id) ?? 0;
        occurrences.set(exercise.id, occurrence + 1);
        const prior = last?.exercises.filter(
          (e) => e.workoutExercise.exercise_id === exercise.id,
        )[occurrence];
        const enabled =
          row.progression_step &&
          !timedMode(exercise.id) &&
          exerciseKindFor(exercise) === "weighted";
        const previous =
          enabled && prior
            ? progressionSets(row, prior.sets).previous
            : await getPreviousPerformance(tx, exercise.id, workout.id);
        const sets = routineSetsFor(
          previous,
          row.target_sets,
          timedMode(exercise.id) ? null : row.target_reps_min,
          await currentWeightUnit(tx, exercise),
        );
        await addExerciseWithSets(
          tx,
          workout.id,
          exercise.id,
          position,
          sets,
          row.group_id,
        );
      }
    },
  );
}

/**
 * A new workout copying a past one: its title, its routine link (only while
 * that routine exists) and the sets that were done, not ticked.
 */
export function startFromWorkout(
  ctx: DbContext,
  workoutId: string,
  now: Date,
  timeZone: string,
): Promise<Workout> {
  return startWorkout(
    ctx,
    now,
    timeZone,
    async (tx) => {
      const source = await getRow(tx, "workouts", workoutId);
      if (source === null)
        throw new NotFoundError(`workouts ${workoutId} not found`);
      const routine =
        source.routine_id === null
          ? null
          : await getRow(tx, "routines", source.routine_id);
      return { routine_id: routine?.id ?? null, title: source.title };
    },
    async (tx, workout) => {
      const wes = await listRows(tx, "workout_exercises", {
        where: { workout_id: workoutId },
      });
      let position = 0;
      for (const we of wes) {
        const exercise = await getRow(tx, "exercises", we.exercise_id);
        if (exercise === null) continue;
        const sets = await listRows(tx, "sets", {
          where: { workout_exercise_id: we.id },
        });
        const copied = copiedSetsFor(
          sets,
          await currentWeightUnit(tx, exercise),
        );
        await addExerciseWithSets(
          tx,
          workout.id,
          exercise.id,
          position++,
          copied,
          we.group_id,
        );
      }
    },
  );
}

export { finishWorkout } from "./actions.ts";

export function discardWorkout(ctx: DbContext, id: string): Promise<void> {
  return softDeleteRow(ctx, "workouts", id);
}

export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}
