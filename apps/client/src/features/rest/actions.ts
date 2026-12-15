import type { DbContext } from "../../db/context.ts";
import { updateRow } from "../../db/repository.ts";
import { MAX_REST_SEC } from "./restTimer.ts";

/** An exercise's default rest in seconds (0 = Off). Seed rows too: a user edit. */
export async function setExerciseRest(
  ctx: DbContext,
  exerciseId: string,
  sec: number,
): Promise<void> {
  const clamped = Math.min(MAX_REST_SEC, Math.max(0, Math.round(sec)));
  await updateRow(ctx, "exercises", exerciseId, {
    default_rest_sec: clamped,
  });
}
