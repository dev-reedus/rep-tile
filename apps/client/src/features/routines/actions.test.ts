import { SEED_EXERCISES } from "@reptile/exercise-data";
import { describe, expect, it } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { listRows, softDeleteRow } from "../../db/repository.ts";
import { seedExercises } from "../../db/seed.ts";
import { addExercise, testContext } from "../../db/test/helpers.ts";
import {
  addRoutineExercises,
  createFromStarter,
  createRoutine,
  deleteRoutine,
  moveRoutineExercise,
  removeRoutineExercise,
  renameRoutine,
  restoreRoutine,
  restoreRoutineExercise,
  updateRoutineExercise,
} from "./actions.ts";
import { getRoutineDetail, listRoutines } from "./queries.ts";

const t = (key: string) => `T:${key}`;

async function routineWith(ctx: DbContext, n: number) {
  const r = await createRoutine(ctx, "Push");
  const ids: string[] = [];
  for (let i = 0; i < n; i++)
    ids.push((await addExercise(ctx, { name: `Ex ${String(i)}` })).id);
  await addRoutineExercises(ctx, r.id, ids);
  return { r, ids };
}

const itemsOf = async (ctx: DbContext, id: string) =>
  ((await getRoutineDetail(ctx, id))?.items ?? []).map((i) => i.exercise.name);

describe("routine actions", () => {
  it("create and rename trim the name and refuse an empty one", async () => {
    const ctx = await testContext();
    const r = await createRoutine(ctx, "  Push  ");
    expect(r.name).toBe("Push");
    await expect(createRoutine(ctx, "   ")).rejects.toThrow(RangeError);
    await renameRoutine(ctx, r.id, " Pull ");
    expect((await getRoutineDetail(ctx, r.id))?.routine.name).toBe("Pull");
    await expect(renameRoutine(ctx, r.id, "")).rejects.toThrow(RangeError);
  });

  it("new routines go to the end of the list", async () => {
    const ctx = await testContext();
    const a = await createRoutine(ctx, "A");
    const b = await createRoutine(ctx, "B");
    await deleteRoutine(ctx, b.id);
    const c = await createRoutine(ctx, "C");
    expect(c.position).toBeGreaterThan(b.position);
    expect((await listRoutines(ctx)).map((x) => x.routine.id)).toEqual([
      a.id,
      c.id,
    ]);
  });

  it("added exercises get 3 × 8 and the exercise's rest", async () => {
    const ctx = await testContext();
    const r = await createRoutine(ctx, "Push");
    const ex = await addExercise(ctx, { default_rest_sec: 150 });
    await addRoutineExercises(ctx, r.id, [ex.id]);
    const [row] = await listRows(ctx, "routine_exercises", {
      where: { routine_id: r.id },
    });
    expect(row).toMatchObject({
      exercise_id: ex.id,
      position: 0,
      target_sets: 3,
      target_reps_min: 8,
      target_reps_max: 8,
      rest_sec: 150,
      group_id: null,
    });
  });

  it("sets and reps clamp, and reps are one number", async () => {
    const ctx = await testContext();
    const { r } = await routineWith(ctx, 1);
    const id = (await getRoutineDetail(ctx, r.id))?.items[0]?.row.id ?? "";
    await updateRoutineExercise(ctx, id, { sets: 0, reps: 99 });
    let row = (await getRoutineDetail(ctx, r.id))?.items[0]?.row;
    expect(row).toMatchObject({
      target_sets: 1,
      target_reps_min: 50,
      target_reps_max: 50,
    });
    await updateRoutineExercise(ctx, id, { sets: 12 });
    await updateRoutineExercise(ctx, id, { reps: 0 });
    row = (await getRoutineDetail(ctx, r.id))?.items[0]?.row;
    expect(row).toMatchObject({
      target_sets: 10,
      target_reps_min: 1,
      target_reps_max: 1,
    });
  });

  it("remove, restore and move", async () => {
    const ctx = await testContext();
    const { r } = await routineWith(ctx, 3);
    const rows = (await getRoutineDetail(ctx, r.id))?.items ?? [];
    await removeRoutineExercise(ctx, rows[1]?.row.id ?? "");
    expect(await itemsOf(ctx, r.id)).toEqual(["Ex 0", "Ex 2"]);
    await restoreRoutineExercise(ctx, rows[1]?.row.id ?? "");
    expect(await itemsOf(ctx, r.id)).toEqual(["Ex 0", "Ex 1", "Ex 2"]);
    await moveRoutineExercise(ctx, rows[2]?.row.id ?? "", 0);
    expect(await itemsOf(ctx, r.id)).toEqual(["Ex 2", "Ex 0", "Ex 1"]);
  });

  it("undo restores a deleted routine with all its exercises in order", async () => {
    const ctx = await testContext();
    const { r } = await routineWith(ctx, 3);
    await deleteRoutine(ctx, r.id);
    expect(await listRoutines(ctx)).toEqual([]);
    expect(await getRoutineDetail(ctx, r.id)).toBeNull();
    await restoreRoutine(ctx, r.id);
    expect(await itemsOf(ctx, r.id)).toEqual(["Ex 0", "Ex 1", "Ex 2"]);
  });

  it("skips exercises that were deleted", async () => {
    const ctx = await testContext();
    const { r, ids } = await routineWith(ctx, 2);
    await softDeleteRow(ctx, "exercises", ids[0] ?? "");
    expect(await itemsOf(ctx, r.id)).toEqual(["Ex 1"]);
    expect((await listRoutines(ctx))[0]?.exercises.map((e) => e.name)).toEqual([
      "Ex 1",
    ]);
  });

  it("a starter creates the user's own routines from the plan", async () => {
    const ctx = await testContext();
    await seedExercises(ctx, SEED_EXERCISES);
    const made = await createFromStarter(ctx, "pushPullLegs", t);
    expect(made.map((r) => r.name)).toEqual([
      "T:routines.starters.push",
      "T:routines.starters.pull",
      "T:routines.starters.legs",
    ]);
    const push = await getRoutineDetail(ctx, made[0]?.id ?? "");
    expect(
      push?.items.map(
        (i) =>
          `${i.exercise.name} ${String(i.row.target_sets)}x${String(i.row.target_reps_min)}`,
      )[0],
    ).toBe("Barbell bench press 3x5");
    expect(push?.items).toHaveLength(6);
    expect((await listRoutines(ctx)).map((x) => x.routine.name)).toEqual(
      made.map((r) => r.name),
    );
  });
});
