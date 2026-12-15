import type { DbContext } from "../../db/context.ts";
import { NotFoundError } from "../../db/errors.ts";
import { getRow, softDeleteRow, updateRow } from "../../db/repository.ts";
import { withTransaction } from "../../db/transaction.ts";
import { localDate } from "../workout/startWorkout.ts";
import { markPastHistoryChanged } from "../workout/useWorkoutDetail.ts";

/** Soft-deletes a workout with its exercises and sets. */
export function deleteWorkout(ctx: DbContext, id: string): Promise<void> {
  markPastHistoryChanged();
  return softDeleteRow(ctx, "workouts", id);
}

/** New start and end; local_date follows the start in the workout's timezone. */
export function updateWorkoutTimes(
  ctx: DbContext,
  id: string,
  times: { startedAt: string; endedAt: string },
): Promise<void> {
  markPastHistoryChanged();
  return withTransaction(ctx, async (tx) => {
    const workout = await getRow(tx, "workouts", id);
    if (workout === null) throw new NotFoundError(`workouts ${id} not found`);
    await updateRow(tx, "workouts", id, {
      started_at: times.startedAt,
      ended_at: times.endedAt,
      local_date: localDate(new Date(times.startedAt), workout.timezone),
    });
  });
}
