import type { Workout } from "@reptile/shared";
import type { DbContext } from "../../db/context.ts";
import { getActiveWorkout } from "../../db/queries.ts";
import { insertRow, softDeleteRow, updateRow } from "../../db/repository.ts";
import { withTransaction } from "../../db/transaction.ts";

/** YYYY-MM-DD of `now` in `timeZone`. */
export function localDate(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Starts a workout, or returns the active one: only one runs at a time. */
export function startEmptyWorkout(
  ctx: DbContext,
  now: Date,
  timeZone: string,
): Promise<Workout> {
  return withTransaction(ctx, async (tx) => {
    const active = await getActiveWorkout(tx);
    if (active !== null) return active;
    return insertRow(tx, "workouts", {
      started_at: tx.now(),
      ended_at: null,
      local_date: localDate(now, timeZone),
      timezone: timeZone,
      routine_id: null,
      notes: null,
      title: null,
    });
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
