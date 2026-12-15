import { describe, expect, it } from "vitest";
import { getRow } from "../../db/repository.ts";
import { getActiveWorkout } from "../../db/queries.ts";
import { testContext } from "../../db/test/helpers.ts";
import {
  discardWorkout,
  finishWorkout,
  startEmptyWorkout,
} from "./startWorkout.ts";

const lateEvening = new Date("2026-01-01T23:30:00Z");

describe("startEmptyWorkout", () => {
  it("stores the local date in the device time zone", async () => {
    const ctx = await testContext();
    const w = await startEmptyWorkout(ctx, lateEvening, "Europe/Rome");
    expect(w.local_date).toBe("2026-01-02");
    expect(w.timezone).toBe("Europe/Rome");
    expect(w.ended_at).toBeNull();
    expect(w.routine_id).toBeNull();
    expect((await getActiveWorkout(ctx))?.id).toBe(w.id);
  });

  it("uses the calendar date west of UTC too", async () => {
    const ctx = await testContext();
    const w = await startEmptyWorkout(ctx, lateEvening, "America/New_York");
    expect(w.local_date).toBe("2026-01-01");
  });

  it("finish sets ended_at, discard soft-deletes", async () => {
    const ctx = await testContext();
    const a = await startEmptyWorkout(ctx, lateEvening, "Europe/Rome");
    await finishWorkout(ctx, a.id);
    expect((await getRow(ctx, "workouts", a.id))?.ended_at).not.toBeNull();
    expect(await getActiveWorkout(ctx)).toBeNull();

    const b = await startEmptyWorkout(ctx, lateEvening, "Europe/Rome");
    await discardWorkout(ctx, b.id);
    expect(await getRow(ctx, "workouts", b.id)).toBeNull();
    expect(await getActiveWorkout(ctx)).toBeNull();
  });
});
