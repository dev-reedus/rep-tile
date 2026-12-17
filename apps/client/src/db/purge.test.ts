import { describe, it, expect } from "vitest";
import { previewPurge, purgeDeleted } from "./purge.ts";
import {
  addExercise,
  addWorkout,
  addWorkoutExercise,
  addSet,
  testContext,
} from "./test/helpers.ts";
import { softDeleteRow, restoreRow, getRow, insertRow } from "./repository.ts";
import { buildExport } from "../features/data/exportJson.ts";
import {
  readExport,
  importExport,
  needsImportChoice,
} from "../features/data/importJson.ts";
import { listOutbox } from "./outbox.ts";

describe("clear removed data", () => {
  it("keeps historical references and deletion markers through undo and Merge", async () => {
    const ctx = await testContext();
    const exercise = await addExercise(ctx, {
      name: "private custom",
      aliases: ["private alias"],
      is_custom: true,
      source: "user",
    });
    const live = await addWorkout(ctx, { title: "still here" });
    const w = await addWorkout(ctx, {
      title: "private title",
      notes: "private workout",
    });
    const entry = await addWorkoutExercise(ctx, w.id, exercise.id, {
      notes: "private entry",
    });
    await addSet(ctx, entry.id, { weight_value: 91, reps: 9 });
    const routine = await insertRow(ctx, "routines", {
      name: "private routine",
      notes: "private notes",
      position: 0,
    });
    await insertRow(ctx, "routine_exercises", {
      routine_id: routine.id,
      exercise_id: exercise.id,
      position: 0,
      target_sets: 3,
      target_reps_min: 5,
      target_reps_max: 9,
      rest_sec: 80,
      group_id: null,
    });
    const old = await buildExport(ctx);
    await softDeleteRow(ctx, "workouts", w.id);
    await softDeleteRow(ctx, "routines", routine.id);
    await softDeleteRow(ctx, "exercises", exercise.id);
    const preview = await previewPurge(ctx);
    expect(preview.rows).toHaveLength(6);
    expect(await purgeDeleted(ctx, preview)).toBe(true);
    expect((await previewPurge(ctx)).rows).toEqual([]);
    await restoreRow(ctx, "workouts", w.id);
    for (const rows of Object.values(old.data))
      for (const row of rows) row.updated_at = "2099-01-01T00:00:00.000Z";
    expect((await importExport(ctx, old, "merge")).ok).toBe(true);
    const backup = await buildExport(ctx);
    expect(JSON.stringify(backup)).not.toContain("private");
    expect(backup.data.sets[0]).toMatchObject({
      weight_value: null,
      reps: null,
    });
    expect(await getRow(ctx, "workouts", w.id)).toBeNull();
    expect((await getRow(ctx, "workouts", live.id))?.title).toBe("still here");
    expect(readExport(JSON.stringify(backup)).ok).toBe(true);
    expect(
      (await listOutbox(ctx.db)).filter((r) => r.op === "delete"),
    ).toHaveLength(6);
    expect((await importExport(ctx, old, "replace")).ok).toBe(true);
    expect((await getRow(ctx, "workouts", w.id))?.title).toBe("private title");
  });
  it("retains referenced custom exercises until the last workout or routine is removed", async () => {
    const ctx = await testContext();
    const exercise = await addExercise(ctx, {
      is_custom: true,
      source: "user",
    });
    const w = await addWorkout(ctx);
    await addWorkoutExercise(ctx, w.id, exercise.id);
    const routine = await insertRow(ctx, "routines", {
      name: "Push",
      notes: null,
      position: 0,
    });
    await insertRow(ctx, "routine_exercises", {
      routine_id: routine.id,
      exercise_id: exercise.id,
      position: 0,
      target_sets: 3,
      target_reps_min: 5,
      target_reps_max: 9,
      rest_sec: 80,
      group_id: null,
    });
    await softDeleteRow(ctx, "exercises", exercise.id);
    expect(await previewPurge(ctx)).toEqual({ rows: [], retained: 1 });
    await softDeleteRow(ctx, "workouts", w.id);
    const preview = await previewPurge(ctx);
    expect(preview.retained).toBe(1);
    expect(await purgeDeleted(ctx, preview)).toBe(true);
    const stored = () =>
      getRow(ctx, "exercises", exercise.id, { includeDeleted: true });
    expect(await stored()).toMatchObject({
      name: exercise.name,
      primary_muscles: exercise.primary_muscles,
      equipment: exercise.equipment,
    });
    await softDeleteRow(ctx, "routines", routine.id);
    expect(await purgeDeleted(ctx, await previewPurge(ctx))).toBe(true);
    expect((await stored())?.name).toBe("—");
  });
  it("offers Replace even after clearing the last workout", async () => {
    const ctx = await testContext();
    const w = await addWorkout(ctx);
    await softDeleteRow(ctx, "workouts", w.id);
    await purgeDeleted(ctx, await previewPurge(ctx));
    expect(await needsImportChoice(ctx)).toBe(true);
  });
  it("refuses a stale preview without clearing either item", async () => {
    const ctx = await testContext();
    const a = await addWorkout(ctx, { title: "one" });
    const b = await addWorkout(ctx, { title: "two" });
    await softDeleteRow(ctx, "workouts", a.id);
    const preview = await previewPurge(ctx);
    await softDeleteRow(ctx, "workouts", b.id);
    expect(await purgeDeleted(ctx, preview)).toBe(false);
    expect(
      (await buildExport(ctx)).data.workouts.map((w) => w.title).sort(),
    ).toEqual(["one", "two"]);
  });
});
