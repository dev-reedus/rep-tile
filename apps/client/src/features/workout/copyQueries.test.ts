import type { Muscle } from "@reptile/shared";
import { describe, expect, it } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { softDeleteRow } from "../../db/repository.ts";
import {
  addExercise,
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../../db/test/helpers.ts";
import {
  copyPreview,
  firstAndLastWorkoutDay,
  workoutDaysInMonth,
  workoutsOnDay,
} from "./copyQueries.ts";

const on = (ctx: DbContext, day: string, time = "10:00", extra = {}) =>
  addWorkout(ctx, {
    started_at: `${day}T${time}:00.000Z`,
    ended_at: `${day}T${time}:30.000Z`,
    local_date: day,
    ...extra,
  });

describe("copy queries", () => {
  it("count finished, live workouts per local day of a month", async () => {
    const ctx = await testContext();
    await on(ctx, "2026-12-08");
    await on(ctx, "2026-12-09", "08:00");
    await on(ctx, "2026-12-09", "18:00");
    await on(ctx, "2026-11-30");
    const gone = await on(ctx, "2026-12-10");
    await softDeleteRow(ctx, "workouts", gone.id);
    await on(ctx, "2026-12-11", "10:00", { ended_at: null });
    expect(
      Object.fromEntries(
        await workoutDaysInMonth(ctx, { year: 2026, month: 12 }),
      ),
    ).toEqual({
      "2026-12-08": { count: 1, areas: [] },
      "2026-12-09": { count: 2, areas: [] },
    });
  });

  it("a day's areas add up all its workouts; ties keep the order trained", async () => {
    const ctx = await testContext();
    const log = async (
      day: string,
      time: string,
      muscle: Muscle,
      n: number,
    ) => {
      const w = await on(ctx, day, time);
      const ex = await addExercise(ctx, { primary_muscles: [muscle] });
      const we = await addWorkoutExercise(ctx, w.id, ex.id);
      for (let i = 0; i < n; i++) await addSet(ctx, we.id, { position: i });
    };
    await log("2026-12-08", "08:00", "lats", 3);
    await log("2026-12-08", "12:00", "chest", 4);
    await log("2026-12-08", "18:00", "upper_back", 2);
    await log("2026-12-09", "18:00", "quads", 2);
    await log("2026-12-09", "08:00", "biceps", 2);
    const days = await workoutDaysInMonth(ctx, { year: 2026, month: 12 });
    expect(days.get("2026-12-08")).toEqual({
      count: 3,
      areas: ["back", "chest"],
    });
    expect(days.get("2026-12-09")).toEqual({
      count: 2,
      areas: ["arms", "legs"],
    });
  });

  it("marks by local_date, not the UTC day", async () => {
    const ctx = await testContext();
    // 23:30 in New York on the 8th is the 9th in UTC.
    await addWorkout(ctx, {
      started_at: "2026-12-09T04:30:00.000Z",
      ended_at: "2026-12-09T05:30:00.000Z",
      local_date: "2026-12-08",
      timezone: "America/New_York",
    });
    expect([
      ...(await workoutDaysInMonth(ctx, { year: 2026, month: 12 })).keys(),
    ]).toEqual(["2026-12-08"]);
    expect(await workoutsOnDay(ctx, "2026-12-09")).toEqual([]);
    expect(await workoutsOnDay(ctx, "2026-12-08")).toHaveLength(1);
  });

  it("a day's workouts in start order; first and last day", async () => {
    const ctx = await testContext();
    expect(await firstAndLastWorkoutDay(ctx)).toBeNull();
    const late = await on(ctx, "2026-12-09", "18:00");
    const early = await on(ctx, "2026-12-09", "08:00");
    await on(ctx, "2025-03-02");
    await on(ctx, "2026-12-20", "10:00", { ended_at: null });
    expect((await workoutsOnDay(ctx, "2026-12-09")).map((w) => w.id)).toEqual([
      early.id,
      late.id,
    ]);
    expect(await firstAndLastWorkoutDay(ctx)).toEqual({
      first: "2025-03-02",
      last: "2026-12-09",
    });
  });

  it("the preview lists exercises with their done sets", async () => {
    const ctx = await testContext();
    const w = await on(ctx, "2026-12-08");
    const bench = await addExercise(ctx, { name: "Bench" });
    const we = await addWorkoutExercise(ctx, w.id, bench.id);
    await addSet(ctx, we.id, { position: 0, completed_at: null });
    await addSet(ctx, we.id, { position: 1 });
    const gone = await addExercise(ctx, { name: "Gone" });
    await addWorkoutExercise(ctx, w.id, gone.id, { position: 1 });
    await softDeleteRow(ctx, "exercises", gone.id);
    const preview = await copyPreview(ctx, w.id);
    expect(preview?.workout.id).toBe(w.id);
    expect(preview?.lines.map((l) => [l.exercise.name, l.sets.length])).toEqual(
      [["Bench", 1]],
    );
  });
});
