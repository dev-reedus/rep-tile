import type { DbContext } from "../../db/context.ts";
import { updateRow } from "../../db/repository.ts";

/** "Short free text" (AGENT.md): longer input is cut, never rejected. */
export const NOTE_MAX = 500;

/** Trimmed and cut to NOTE_MAX; blank → null. Inner line breaks stay. */
export function cleanNote(text: string): string | null {
  const trimmed = text.trim().slice(0, NOTE_MAX).trim();
  return trimmed === "" ? null : trimmed;
}

/** The note on one exercise of a workout (that session only). */
export async function updateExerciseNote(
  ctx: DbContext,
  workoutExerciseId: string,
  text: string,
): Promise<void> {
  await updateRow(ctx, "workout_exercises", workoutExerciseId, {
    notes: cleanNote(text),
  });
}

export async function updateWorkoutNote(
  ctx: DbContext,
  workoutId: string,
  text: string,
): Promise<void> {
  await updateRow(ctx, "workouts", workoutId, { notes: cleanNote(text) });
}
