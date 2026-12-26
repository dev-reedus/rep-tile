import { CATALOG } from "@reptile/exercise-data";
import type { Routine } from "@reptile/shared";
import type { DbContext } from "../../db/context.ts";
import { NotFoundError } from "../../db/errors.ts";
import {
  getRow,
  insertRow,
  listRows,
  restoreRow,
  softDeleteRow,
  updateRow,
} from "../../db/repository.ts";
import { withTransaction } from "../../db/transaction.ts";
import { STARTERS, type StarterId } from "./starters.ts";

export const SETS_MIN = 1;
export const SETS_MAX = 10;
export const REPS_MIN = 1;
export const REPS_MAX = 50;
export const NEW_SETS = 3;
export const NEW_REPS = 8;

const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, Math.round(n)));

function cleanName(name: string): string {
  const trimmed = name.trim();
  if (trimmed === "") throw new RangeError("A routine needs a name");
  return trimmed;
}

/** Highest position among all rows (deleted too, so an undo can't collide) + 1. */
const nextPosition = (rows: readonly { position: number }[]) =>
  Math.max(-1, ...rows.map((r) => r.position)) + 1;

export async function createRoutine(
  ctx: DbContext,
  name: string,
): Promise<Routine> {
  const clean = cleanName(name);
  return await withTransaction(ctx, async (tx) => {
    const all = await listRows(tx, "routines", { includeDeleted: true });
    return insertRow(tx, "routines", {
      name: clean,
      notes: null,
      position: nextPosition(all),
    });
  });
}

export async function renameRoutine(
  ctx: DbContext,
  id: string,
  name: string,
): Promise<void> {
  await updateRow(ctx, "routines", id, { name: cleanName(name) });
}

/** Soft-deletes the routine and (cascade) its exercises; workouts are untouched. */
export function deleteRoutine(ctx: DbContext, id: string): Promise<void> {
  return softDeleteRow(ctx, "routines", id);
}

export function restoreRoutine(ctx: DbContext, id: string): Promise<void> {
  return restoreRow(ctx, "routines", id);
}

/** Appends exercises at 3 × 8, each with its own default rest. */
export function addRoutineExercises(
  ctx: DbContext,
  routineId: string,
  exerciseIds: readonly string[],
  targets: readonly { sets: number; reps: number }[] = [],
): Promise<void> {
  return withTransaction(ctx, async (tx) => {
    const all = await listRows(tx, "routine_exercises", {
      where: { routine_id: routineId },
      includeDeleted: true,
    });
    let position = nextPosition(all);
    for (const [i, exerciseId] of exerciseIds.entries()) {
      const exercise = await getRow(tx, "exercises", exerciseId);
      if (exercise === null)
        throw new NotFoundError(`exercises ${exerciseId} not found`);
      const target = targets[i];
      const reps = clamp(target?.reps ?? NEW_REPS, REPS_MIN, REPS_MAX);
      await insertRow(tx, "routine_exercises", {
        routine_id: routineId,
        exercise_id: exerciseId,
        position: position++,
        target_sets: clamp(target?.sets ?? NEW_SETS, SETS_MIN, SETS_MAX),
        target_reps_min: reps,
        target_reps_max: reps,
        rest_sec: exercise.default_rest_sec,
        group_id: null,
      });
    }
  });
}

/** Sets 1–10; reps 1–50, stored as both ends of the range. */
export async function updateRoutineExercise(
  ctx: DbContext,
  id: string,
  patch: { sets?: number; reps?: number },
): Promise<void> {
  const reps =
    patch.reps === undefined
      ? undefined
      : clamp(patch.reps, REPS_MIN, REPS_MAX);
  await updateRow(ctx, "routine_exercises", id, {
    ...(patch.sets === undefined
      ? {}
      : { target_sets: clamp(patch.sets, SETS_MIN, SETS_MAX) }),
    ...(reps === undefined
      ? {}
      : { target_reps_min: reps, target_reps_max: reps }),
  });
}

export function removeRoutineExercise(
  ctx: DbContext,
  id: string,
): Promise<void> {
  return softDeleteRow(ctx, "routine_exercises", id);
}

export function restoreRoutineExercise(
  ctx: DbContext,
  id: string,
): Promise<void> {
  return restoreRow(ctx, "routine_exercises", id);
}

/** Moves one routine exercise to `toIndex` and renumbers the live ones 0..n. */
export function moveRoutineExercise(
  ctx: DbContext,
  id: string,
  toIndex: number,
): Promise<void> {
  return withTransaction(ctx, async (tx) => {
    const row = await getRow(tx, "routine_exercises", id);
    if (row === null)
      throw new NotFoundError(`routine_exercises ${id} not found`);
    const list = await listRows(tx, "routine_exercises", {
      where: { routine_id: row.routine_id },
    });
    const from = list.findIndex((r) => r.id === id);
    const [moved] = list.splice(from, 1);
    if (moved === undefined) return;
    list.splice(Math.max(0, Math.min(toIndex, list.length)), 0, moved);
    for (const [i, r] of list.entries()) {
      if (r.position !== i)
        await updateRow(tx, "routine_exercises", r.id, { position: i });
    }
  });
}

const SEED_ID_BY_SLUG = new Map(CATALOG.map((e) => [e.slug, e.id]));

/** Creates the plan's routines (names in the current language), in one go. */
export function createFromStarter(
  ctx: DbContext,
  id: StarterId,
  t: (key: string) => string,
): Promise<Routine[]> {
  return withTransaction(ctx, async (tx) => {
    const made: Routine[] = [];
    for (const plan of STARTERS[id]) {
      const routine = await createRoutine(tx, t(plan.nameKey));
      const ids = plan.items.map((item) => {
        const exerciseId = SEED_ID_BY_SLUG.get(item.slug);
        if (exerciseId === undefined)
          throw new NotFoundError(`seed exercise ${item.slug} not found`);
        return exerciseId;
      });
      await addRoutineExercises(tx, routine.id, ids, plan.items);
      made.push(routine);
    }
    return made;
  });
}

export type ProgressionPatch = {
  target_reps_min: number;
  target_reps_max: number;
  progression_step: number | null;
};
export async function saveProgression(
  ctx: DbContext,
  id: string,
  patch: ProgressionPatch,
) {
  if (patch.target_reps_min < REPS_MIN || patch.target_reps_max > REPS_MAX)
    throw new RangeError("Invalid progression target");
  await updateRow(ctx, "routine_exercises", id, patch);
}
