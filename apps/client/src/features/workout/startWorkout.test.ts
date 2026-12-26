import { describe, expect, it } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { getRow, listRows, softDeleteRow } from "../../db/repository.ts";
import { getActiveWorkout, getWorkoutDetail } from "../../db/queries.ts";
import { updateRow } from "../../db/repository.ts";
import {
  addExercise,
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../../db/test/helpers.ts";
import {
  addRoutineExercises,
  createRoutine,
  deleteRoutine,
  removeRoutineExercise,
  saveProgression,
  updateRoutineExercise,
} from "../routines/actions.ts";
import {
  discardWorkout,
  finishWorkout,
  startEmptyWorkout,
  startFromRoutine,
  startFromWorkout,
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

  it("returns the active workout instead of starting a second one", async () => {
    const ctx = await testContext();
    const [a, b] = await Promise.all([
      startEmptyWorkout(ctx, lateEvening, "Europe/Rome"),
      startEmptyWorkout(ctx, lateEvening, "Europe/Rome"),
    ]);
    expect(b.id).toBe(a.id);
    const open = await ctx.db.all(
      "SELECT id FROM workouts WHERE ended_at IS NULL AND deleted_at IS NULL",
    );
    expect(open).toHaveLength(1);
  });
});

const DONE = "2025-12-01T10:30:00.000Z";

/** A finished workout before the test clock with done sets per exercise. */
async function past(
  ctx: DbContext,
  items: {
    exerciseId: string;
    sets: {
      w: number;
      reps: number;
      type?: "warmup" | "working";
      done?: boolean;
    }[];
  }[],
  patch: { title?: string | null; routine_id?: string | null } = {},
) {
  const w = await addWorkout(ctx, {
    started_at: "2025-12-01T10:00:00.000Z",
    ended_at: "2025-12-01T11:00:00.000Z",
    local_date: "2025-12-01",
    ...patch,
  });
  for (const [i, item] of items.entries()) {
    const we = await addWorkoutExercise(ctx, w.id, item.exerciseId, {
      position: i,
    });
    for (const [j, set] of item.sets.entries())
      await addSet(ctx, we.id, {
        position: j,
        set_type: set.type ?? "working",
        weight_value: set.w,
        reps: set.reps,
        completed_at: set.done === false ? null : DONE,
      });
  }
  return w;
}

async function shape(ctx: DbContext, workoutId: string) {
  const detail = await getWorkoutDetail(ctx, workoutId);
  const out: string[] = [];
  for (const e of detail?.exercises ?? []) {
    const ex = await getRow(ctx, "exercises", e.workoutExercise.exercise_id);
    const sets = e.sets
      .map(
        (x) =>
          `${x.set_type === "warmup" ? "w" : ""}${String(x.weight_value)}x${String(x.reps)}${x.completed_at === null ? "" : "!"}`,
      )
      .join(" ");
    out.push(`${ex?.name ?? "?"}: ${sets}`);
  }
  return out;
}

describe("startFromRoutine", () => {
  it("progresses only the last matching routine and never compounds a discarded workout", async () => {
    const ctx = await testContext();
    const bench = await addExercise(ctx, { name: "Bench" });
    const r = await createRoutine(ctx, "Push");
    await addRoutineExercises(ctx, r.id, [bench.id], [{ sets: 2, reps: 6 }]);
    const [row] = await listRows(ctx, "routine_exercises");
    if (!row) throw Error("missing exercise");
    await saveProgression(ctx, row.id, {
      target_reps_min: 6,
      target_reps_max: 8,
      progression_step: 2.5,
    });
    const old = await past(
      ctx,
      [
        {
          exerciseId: bench.id,
          sets: [
            { type: "warmup", w: 60, reps: 3 },
            { w: 100, reps: 8 },
            { w: 95, reps: 9 },
          ],
        },
      ],
      { routine_id: r.id },
    );
    const other = await addWorkout(ctx, {
      started_at: "2025-12-15T10:00:00.000Z",
      ended_at: "2025-12-15T11:00:00.000Z",
      local_date: "2025-12-15",
    });
    const ex = await addWorkoutExercise(ctx, other.id, bench.id);
    await addSet(ctx, ex.id, {
      weight_value: 80,
      reps: 4,
      completed_at: other.ended_at,
    });
    for (let i = 0; i < 2; i++) {
      const w = await startFromRoutine(ctx, r.id, lateEvening, "Europe/Rome");
      expect(await shape(ctx, w.id)).toEqual(["Bench: w60x3 102.5x6 97.5x6"]);
      await discardWorkout(ctx, w.id);
    }
    expect(await shape(ctx, old.id)).toEqual(["Bench: w60x3! 100x8! 95x9!"]);
  });

  it("creates the routine's exercises and sets, titled and linked", async () => {
    const ctx = await testContext();
    const bench = await addExercise(ctx, { name: "Bench" });
    const row = await addExercise(ctx, { name: "Row" });
    await past(ctx, [
      {
        exerciseId: bench.id,
        sets: [
          { w: 60, reps: 8, type: "warmup" },
          { w: 100, reps: 5 },
        ],
      },
    ]);
    const r = await createRoutine(ctx, "Push");
    await addRoutineExercises(ctx, r.id, [bench.id, row.id]);
    const w = await startFromRoutine(ctx, r.id, lateEvening, "Europe/Rome");
    expect(w).toMatchObject({
      routine_id: r.id,
      title: "Push",
      ended_at: null,
      local_date: "2026-01-02",
    });
    expect(await shape(ctx, w.id)).toEqual([
      "Bench: w60x8 100x5 100x5 100x5",
      "Row: nullx8 nullx8 nullx8",
    ]);
  });

  it("skips deleted routine exercises and deleted exercises", async () => {
    const ctx = await testContext();
    const a = await addExercise(ctx, { name: "A" });
    const b = await addExercise(ctx, { name: "B" });
    const c = await addExercise(ctx, { name: "C" });
    const r = await createRoutine(ctx, "Mix");
    await addRoutineExercises(ctx, r.id, [a.id, b.id, c.id]);
    const rows = await listRows(ctx, "routine_exercises", {
      where: { routine_id: r.id },
    });
    await removeRoutineExercise(ctx, rows[0]?.id ?? "");
    await softDeleteRow(ctx, "exercises", b.id);
    await updateRoutineExercise(ctx, rows[2]?.id ?? "", { sets: 1 });
    const w = await startFromRoutine(ctx, r.id, lateEvening, "Europe/Rome");
    expect(await shape(ctx, w.id)).toEqual(["C: nullx8"]);
  });

  it("the same exercise twice is prefilled from the same last session", async () => {
    const ctx = await testContext();
    const bench = await addExercise(ctx, { name: "Bench" });
    await past(ctx, [{ exerciseId: bench.id, sets: [{ w: 100, reps: 5 }] }]);
    const r = await createRoutine(ctx, "Twice");
    await addRoutineExercises(ctx, r.id, [bench.id, bench.id]);
    const rows = await listRows(ctx, "routine_exercises", {
      where: { routine_id: r.id },
    });
    for (const x of rows) await updateRoutineExercise(ctx, x.id, { sets: 2 });
    const w = await startFromRoutine(ctx, r.id, lateEvening, "Europe/Rome");
    expect(await shape(ctx, w.id)).toEqual([
      "Bench: 100x5 100x5",
      "Bench: 100x5 100x5",
    ]);
  });

  it("a second start returns the running workout", async () => {
    const ctx = await testContext();
    const r = await createRoutine(ctx, "Push");
    await addRoutineExercises(ctx, r.id, [(await addExercise(ctx)).id]);
    const [a, b] = await Promise.all([
      startFromRoutine(ctx, r.id, lateEvening, "Europe/Rome"),
      startFromRoutine(ctx, r.id, lateEvening, "Europe/Rome"),
    ]);
    expect(b.id).toBe(a.id);
    expect(await listRows(ctx, "workout_exercises")).toHaveLength(1);
    const c = await startEmptyWorkout(ctx, lateEvening, "Europe/Rome");
    expect(c.id).toBe(a.id);
  });
});

describe("startFromWorkout", () => {
  it("copies the done sets, the title and the live routine", async () => {
    const ctx = await testContext();
    const bench = await addExercise(ctx, { name: "Bench" });
    const row = await addExercise(ctx, { name: "Row" });
    const r = await createRoutine(ctx, "Push");
    const src = await past(
      ctx,
      [
        {
          exerciseId: bench.id,
          sets: [
            { w: 60, reps: 8, type: "warmup" },
            { w: 100, reps: 5 },
            { w: 105, reps: 3, done: false },
          ],
        },
        { exerciseId: row.id, sets: [{ w: 70, reps: 8, done: false }] },
      ],
      { title: "Push", routine_id: r.id },
    );
    const w = await startFromWorkout(ctx, src.id, lateEvening, "Europe/Rome");
    expect(w).toMatchObject({
      title: "Push",
      routine_id: r.id,
      ended_at: null,
    });
    expect(w.id).not.toBe(src.id);
    expect(await shape(ctx, w.id)).toEqual([
      "Bench: w60x8 100x5",
      "Row: nullxnull",
    ]);
    expect(await shape(ctx, src.id)).toEqual([
      "Bench: w60x8! 100x5! 105x3",
      "Row: 70x8",
    ]);
  });

  it("notes are never copied", async () => {
    const ctx = await testContext();
    const bench = await addExercise(ctx, { name: "Bench" });
    const src = await past(ctx, [
      { exerciseId: bench.id, sets: [{ w: 100, reps: 5 }] },
    ]);
    await updateRow(ctx, "workouts", src.id, { notes: "slept badly" });
    for (const we of await listRows(ctx, "workout_exercises", {
      where: { workout_id: src.id },
    }))
      await updateRow(ctx, "workout_exercises", we.id, { notes: "seat 4" });
    const w = await startFromWorkout(ctx, src.id, lateEvening, "Europe/Rome");
    expect(w.notes).toBeNull();
    const wes = await listRows(ctx, "workout_exercises", {
      where: { workout_id: w.id },
    });
    expect(wes.map((we) => we.notes)).toEqual([null]);
  });

  it("a deleted routine isn't linked; deleted exercises and sets are skipped", async () => {
    const ctx = await testContext();
    const a = await addExercise(ctx, { name: "A" });
    const b = await addExercise(ctx, { name: "B" });
    const r = await createRoutine(ctx, "Old");
    const src = await past(
      ctx,
      [
        {
          exerciseId: a.id,
          sets: [
            { w: 50, reps: 5 },
            { w: 55, reps: 5 },
          ],
        },
        { exerciseId: b.id, sets: [{ w: 10, reps: 10 }] },
      ],
      { title: "Old", routine_id: r.id },
    );
    await deleteRoutine(ctx, r.id);
    const wes = await listRows(ctx, "workout_exercises", {
      where: { workout_id: src.id },
    });
    await softDeleteRow(ctx, "workout_exercises", wes[1]?.id ?? "");
    const sets = await listRows(ctx, "sets", {
      where: { workout_exercise_id: wes[0]?.id ?? "" },
    });
    await softDeleteRow(ctx, "sets", sets[0]?.id ?? "");
    const w = await startFromWorkout(ctx, src.id, lateEvening, "Europe/Rome");
    expect(w).toMatchObject({ title: "Old", routine_id: null });
    expect(await shape(ctx, w.id)).toEqual(["A: 55x5"]);
  });

  it("returns the running workout instead of copying", async () => {
    const ctx = await testContext();
    const src = await past(ctx, [
      { exerciseId: (await addExercise(ctx)).id, sets: [{ w: 1, reps: 1 }] },
    ]);
    const running = await startEmptyWorkout(ctx, lateEvening, "Europe/Rome");
    const w = await startFromWorkout(ctx, src.id, lateEvening, "Europe/Rome");
    expect(w.id).toBe(running.id);
    expect(await shape(ctx, running.id)).toEqual([]);
  });
});
