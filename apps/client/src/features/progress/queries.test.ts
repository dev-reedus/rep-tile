import { describe, expect, it } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { softDeleteRow } from "../../db/repository.ts";
import { setSetting } from "../../db/settings.ts";
import {
  addExercise,
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../../db/test/helpers.ts";
import { loadExerciseProgress } from "./queries.ts";

async function workoutOn(
  ctx: DbContext,
  day: string,
  opts: { ended?: boolean } = {},
) {
  return addWorkout(ctx, {
    started_at: `${day}T10:00:00.000Z`,
    ended_at: opts.ended === false ? null : `${day}T11:00:00.000Z`,
    local_date: day,
  });
}

describe("loadExerciseProgress", () => {
  it("one session per workout, the in-progress one marked; done sets only", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx, { name: "Bench" });
    const old = await workoutOn(ctx, "2026-01-01");
    const we = await addWorkoutExercise(ctx, old.id, ex.id);
    await addSet(ctx, we.id, { position: 0 });
    await addSet(ctx, we.id, { position: 1, completed_at: null });
    const live = await workoutOn(ctx, "2026-01-08", { ended: false });
    const liveWe = await addWorkoutExercise(ctx, live.id, ex.id);
    await addSet(ctx, liveWe.id);
    const p = await loadExerciseProgress(ctx, ex.id);
    expect(
      p?.sessions.map((s) => [s.localDate, s.inProgress, s.sets.length]),
    ).toEqual([
      ["2026-01-01", false, 1],
      ["2026-01-08", true, 1],
    ]);
  });

  it("two entries, one session", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx, { name: "Bench" });
    const w = await workoutOn(ctx, "2026-01-01");
    const a = await addWorkoutExercise(ctx, w.id, ex.id, { position: 0 });
    const b = await addWorkoutExercise(ctx, w.id, ex.id, { position: 1 });
    await addSet(ctx, a.id);
    await addSet(ctx, b.id);
    const p = await loadExerciseProgress(ctx, ex.id);
    expect(p?.sessions.map((s) => s.sets.length)).toEqual([2]);
  });

  it("deleted sets, entries and workouts are left out", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx, { name: "Bench" });
    const w1 = await workoutOn(ctx, "2026-01-01");
    const we1 = await addWorkoutExercise(ctx, w1.id, ex.id);
    const gone = await addSet(ctx, we1.id, { position: 0 });
    await addSet(ctx, we1.id, { position: 1 });
    await softDeleteRow(ctx, "sets", gone.id);
    const w2 = await workoutOn(ctx, "2026-01-02");
    const we2 = await addWorkoutExercise(ctx, w2.id, ex.id);
    await addSet(ctx, we2.id);
    await softDeleteRow(ctx, "workouts", w2.id);
    const w3 = await workoutOn(ctx, "2026-01-03");
    const we3 = await addWorkoutExercise(ctx, w3.id, ex.id);
    await addSet(ctx, we3.id);
    await softDeleteRow(ctx, "workout_exercises", we3.id);
    const p = await loadExerciseProgress(ctx, ex.id);
    expect(p?.sessions.map((s) => [s.localDate, s.sets.length])).toEqual([
      ["2026-01-01", 1],
    ]);
  });

  it("mixed units convert to the displayed unit", async () => {
    const ctx = await testContext();
    await setSetting(ctx, "weight_unit", "kg");
    const plain = await addExercise(ctx, { name: "Bench" });
    const machine = await addExercise(ctx, {
      name: "Chest press alla macchina",
      unit_override: "lb",
    });
    const w = await workoutOn(ctx, "2026-01-01");
    const we = await addWorkoutExercise(ctx, w.id, machine.id);
    await addSet(ctx, we.id, { weight_value: 100, weight_unit: "kg" });
    await addSet(ctx, we.id, {
      position: 1,
      weight_value: 200,
      weight_unit: "lb",
    });
    expect((await loadExerciseProgress(ctx, plain.id))?.unit).toBe("kg");
    const p = await loadExerciseProgress(ctx, machine.id);
    expect(p?.unit).toBe("lb");
    // Sets keep their own unit; callers convert with toKg/fromKg.
    expect(p?.sessions[0]?.sets.map((s) => s.weight_unit)).toEqual([
      "kg",
      "lb",
    ]);
  });

  it("unknown id is null; a deleted custom exercise still loads", async () => {
    const ctx = await testContext();
    expect(await loadExerciseProgress(ctx, "nope")).toBeNull();
    const ex = await addExercise(ctx, { name: "Old" });
    await softDeleteRow(ctx, "exercises", ex.id);
    const p = await loadExerciseProgress(ctx, ex.id);
    expect(p?.exercise.name).toBe("Old");
    expect(p?.kind).toBe("weighted");
  });
});
