import type { Exercise, Routine, RoutineExercise } from "@reptile/shared";
import type { DbContext } from "../../db/context.ts";
import { getRow, listRows } from "../../db/repository.ts";

export type RoutineItem = { row: RoutineExercise; exercise: Exercise };
export type RoutineDetail = { routine: Routine; items: RoutineItem[] };

async function itemsOf(ctx: DbContext, routineId: string) {
  const rows = await listRows(ctx, "routine_exercises", {
    where: { routine_id: routineId },
  });
  const items: RoutineItem[] = [];
  for (const row of rows) {
    // A deleted exercise is skipped, never an error.
    const exercise = await getRow(ctx, "exercises", row.exercise_id);
    if (exercise !== null) items.push({ row, exercise });
  }
  return items;
}

/** A live routine with its live exercises in order; null if missing or deleted. */
export async function getRoutineDetail(
  ctx: DbContext,
  id: string,
): Promise<RoutineDetail | null> {
  const routine = await getRow(ctx, "routines", id);
  if (routine === null) return null;
  return { routine, items: await itemsOf(ctx, id) };
}

/** Live routines in list order, each with its exercises (for the preview line). */
export async function listRoutines(
  ctx: DbContext,
): Promise<{ routine: Routine; exercises: Exercise[] }[]> {
  const routines = await listRows(ctx, "routines");
  const out = [];
  for (const routine of routines) {
    const items = await itemsOf(ctx, routine.id);
    out.push({ routine, exercises: items.map((i) => i.exercise) });
  }
  return out;
}
