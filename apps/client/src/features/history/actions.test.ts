import { describe, expect, it } from "vitest";
import { getRow } from "../../db/repository.ts";
import {
  addExercise,
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../../db/test/helpers.ts";
import {
  deleteWorkout,
  updateWorkoutTimes,
  updateWorkoutTitle,
} from "./actions.ts";

describe("updateWorkoutTimes", () => {
  it("moves start and end and recomputes local_date in the workout's timezone", async () => {
    const ctx = await testContext();
    const w = await addWorkout(ctx, { timezone: "America/New_York" });
    await updateWorkoutTimes(ctx, w.id, {
      startedAt: "2026-01-10T03:00:00.000Z",
      endedAt: "2026-01-10T04:00:00.000Z",
    });
    const row = await getRow(ctx, "workouts", w.id);
    expect(row?.started_at).toBe("2026-01-10T03:00:00.000Z");
    expect(row?.ended_at).toBe("2026-01-10T04:00:00.000Z");
    expect(row?.local_date).toBe("2026-01-09");
  });
});

describe("deleteWorkout", () => {
  it("soft-deletes the workout with its sets", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const w = await addWorkout(ctx);
    const we = await addWorkoutExercise(ctx, w.id, ex.id);
    const set = await addSet(ctx, we.id);
    await deleteWorkout(ctx, w.id);
    expect(await getRow(ctx, "workouts", w.id)).toBeNull();
    expect(await getRow(ctx, "sets", set.id)).toBeNull();
  });
});

describe("updateWorkoutTitle", () => {
  it("trims; blank clears to null", async () => {
    const ctx = await testContext();
    const w = await addWorkout(ctx);
    await updateWorkoutTitle(ctx, w.id, "  Push day ");
    expect((await getRow(ctx, "workouts", w.id))?.title).toBe("Push day");
    await updateWorkoutTitle(ctx, w.id, "   ");
    expect((await getRow(ctx, "workouts", w.id))?.title).toBeNull();
  });
});
