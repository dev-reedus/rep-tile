import type { Workout } from "@reptile/shared";
import type { DbContext } from "../../db/context.ts";
import { insertRow, softDeleteRow, updateRow } from "../../db/repository.ts";

/** YYYY-MM-DD of `now` in `timeZone`. */
function localDate(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function startEmptyWorkout(
  ctx: DbContext,
  now: Date,
  timeZone: string,
): Promise<Workout> {
  return insertRow(ctx, "workouts", {
    started_at: ctx.now(),
    ended_at: null,
    local_date: localDate(now, timeZone),
    timezone: timeZone,
    routine_id: null,
    notes: null,
  });
}

export async function finishWorkout(ctx: DbContext, id: string): Promise<void> {
  await updateRow(ctx, "workouts", id, { ended_at: ctx.now() });
}

export function discardWorkout(ctx: DbContext, id: string): Promise<void> {
  return softDeleteRow(ctx, "workouts", id);
}

export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}
