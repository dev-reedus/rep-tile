import { saveGroup } from "./groups.ts";
import { startFromWorkout, finishWorkout } from "./startWorkout.ts";
import { describe, expect, it } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { getRow, listRows, updateRow } from "../../db/repository.ts";
import { setSetting } from "../../db/settings.ts";
import {
  addExercise,
  addSet as addSetRow,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../../db/test/helpers.ts";
import {
  addExercises,
  addWarmups,
  undoWarmups,
  swapExercise,
  addSet,
  countNotDone,
  deleteSet,
  finishRemovingNotDone,
  moveExercise,
  removeExercise,
  removeNotDone,
  restoreSetWeights,
  setDone,
  switchCardUnit,
  undoDelete,
  updateSet,
} from "./actions.ts";
import { cardUnit } from "./useWorkoutDetail.ts";

const ACTIVE = {
  started_at: "2026-02-01T10:00:00.000Z",
  ended_at: null,
  local_date: "2026-02-01",
};

async function active(ctx: DbContext) {
  return addWorkout(ctx, ACTIVE);
}

/** A finished earlier workout with `sets` done sets of `exerciseId`. */
async function history(
  ctx: DbContext,
  exerciseId: string,
  sets: { weight_value: number; weight_unit?: "kg" | "lb"; reps: number }[],
) {
  const w = await addWorkout(ctx);
  const we = await addWorkoutExercise(ctx, w.id, exerciseId);
  for (const [i, s] of sets.entries()) {
    await addSetRow(ctx, we.id, { position: i, rir: 2, ...s });
  }
}

const liveExercises = (ctx: DbContext, workoutId: string) =>
  listRows(ctx, "workout_exercises", { where: { workout_id: workoutId } });
const liveSets = (ctx: DbContext, weId: string) =>
  listRows(ctx, "sets", { where: { workout_exercise_id: weId } });

describe("addExercises", () => {
  it("prefills from the last finished workout", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    await history(ctx, ex.id, [
      { weight_value: 100, reps: 5 },
      { weight_value: 100, reps: 5 },
      { weight_value: 97.5, reps: 6 },
    ]);
    const w = await active(ctx);
    await addExercises(ctx, w.id, [ex.id]);
    const [we] = await liveExercises(ctx, w.id);
    const sets = await liveSets(ctx, we?.id ?? "");
    expect(
      sets.map((s) => [
        s.position,
        s.weight_value,
        s.weight_unit,
        s.reps,
        s.rir,
        s.completed_at,
      ]),
    ).toEqual([
      [0, 100, "kg", 5, null, null],
      [1, 100, "kg", 5, null, null],
      [2, 97.5, "kg", 6, null, null],
    ]);
  });

  it("no history gives one empty set in the current unit", async () => {
    const ctx = await testContext();
    await setSetting(ctx, "weight_unit", "lb");
    const ex = await addExercise(ctx);
    const w = await active(ctx);
    await addExercises(ctx, w.id, [ex.id]);
    const [we] = await liveExercises(ctx, w.id);
    const sets = await liveSets(ctx, we?.id ?? "");
    expect(sets).toHaveLength(1);
    expect(sets[0]).toMatchObject({
      weight_value: null,
      weight_unit: "lb",
      reps: null,
      set_type: "working",
    });
  });

  it("the exercise's unit override wins over the setting", async () => {
    const ctx = await testContext();
    await setSetting(ctx, "weight_unit", "lb");
    const ex = await addExercise(ctx, { unit_override: "kg" });
    const w = await active(ctx);
    await addExercises(ctx, w.id, [ex.id]);
    const [we] = await liveExercises(ctx, w.id);
    expect((await liveSets(ctx, we?.id ?? ""))[0]?.weight_unit).toBe("kg");
  });

  it("defaults to kg with no setting", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const w = await active(ctx);
    await addExercises(ctx, w.id, [ex.id]);
    const [we] = await liveExercises(ctx, w.id);
    expect((await liveSets(ctx, we?.id ?? ""))[0]?.weight_unit).toBe("kg");
  });

  it("appends in tap order after existing exercises, same exercise twice allowed", async () => {
    const ctx = await testContext();
    const a = await addExercise(ctx, { name: "A" });
    const b = await addExercise(ctx, { name: "B" });
    const w = await active(ctx);
    await addExercises(ctx, w.id, [b.id]);
    await addExercises(ctx, w.id, [a.id, b.id]);
    const wes = await liveExercises(ctx, w.id);
    expect(wes.map((we) => [we.exercise_id, we.position])).toEqual([
      [b.id, 0],
      [a.id, 1],
      [b.id, 2],
    ]);
  });

  it("caps prefill at 10 sets", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    await history(
      ctx,
      ex.id,
      Array.from({ length: 12 }, () => ({ weight_value: 50, reps: 10 })),
    );
    const w = await active(ctx);
    await addExercises(ctx, w.id, [ex.id]);
    const [we] = await liveExercises(ctx, w.id);
    expect(await liveSets(ctx, we?.id ?? "")).toHaveLength(10);
  });
});

async function oneExercise() {
  const ctx = await testContext();
  const ex = await addExercise(ctx);
  const w = await active(ctx);
  await addExercises(ctx, w.id, [ex.id]);
  const [we] = await liveExercises(ctx, w.id);
  if (we === undefined) throw new Error("no exercise");
  const [set] = await liveSets(ctx, we.id);
  if (set === undefined) throw new Error("no set");
  return { ctx, w, we, set };
}

describe("set edits", () => {
  it("addSet copies the last set", async () => {
    const { ctx, we, set } = await oneExercise();
    await updateSet(ctx, set.id, { weight_value: 60, reps: 8, rir: 2 });
    const added = await addSet(ctx, we.id);
    expect(added).toMatchObject({
      position: 1,
      weight_value: 60,
      reps: 8,
      rir: 2,
      completed_at: null,
    });
  });

  it("changing a set to warm-up clears its RIR", async () => {
    const { ctx, set } = await oneExercise();
    await updateSet(ctx, set.id, { rir: 2 });
    await updateSet(ctx, set.id, { set_type: "warmup" });
    expect(await getRow(ctx, "sets", set.id)).toMatchObject({
      set_type: "warmup",
      rir: null,
    });
  });

  it("marking done needs reps", async () => {
    const { ctx, set } = await oneExercise();
    await expect(setDone(ctx, set.id, true)).rejects.toBeInstanceOf(RangeError);
    await updateSet(ctx, set.id, { reps: 0 });
    await expect(setDone(ctx, set.id, true)).rejects.toBeInstanceOf(RangeError);
  });

  it("clearing or zeroing the reps of a done set un-ticks it", async () => {
    const { ctx, set } = await oneExercise();
    await updateSet(ctx, set.id, { reps: 5 });
    await setDone(ctx, set.id, true);
    await updateSet(ctx, set.id, { reps: 0 });
    expect(await getRow(ctx, "sets", set.id)).toMatchObject({
      reps: 0,
      completed_at: null,
    });
    await updateSet(ctx, set.id, { reps: 5 });
    await setDone(ctx, set.id, true);
    await updateSet(ctx, set.id, { reps: null });
    expect((await getRow(ctx, "sets", set.id))?.completed_at).toBeNull();
  });

  it("other edits keep a done set done", async () => {
    const { ctx, set } = await oneExercise();
    await updateSet(ctx, set.id, { reps: 5 });
    await setDone(ctx, set.id, true);
    await updateSet(ctx, set.id, { weight_value: 50, reps: 4 });
    expect((await getRow(ctx, "sets", set.id))?.completed_at).not.toBeNull();
  });

  it("setDone toggles completed_at", async () => {
    const { ctx, set } = await oneExercise();
    await updateSet(ctx, set.id, { reps: 5 });
    await setDone(ctx, set.id, true);
    expect((await getRow(ctx, "sets", set.id))?.completed_at).not.toBeNull();
    await setDone(ctx, set.id, false);
    expect((await getRow(ctx, "sets", set.id))?.completed_at).toBeNull();
  });

  it("deleteSet then undoDelete restores it", async () => {
    const { ctx, set } = await oneExercise();
    await deleteSet(ctx, set.id);
    expect(await getRow(ctx, "sets", set.id)).toBeNull();
    await undoDelete(ctx, "sets", set.id);
    expect(await getRow(ctx, "sets", set.id)).not.toBeNull();
  });

  it("removeExercise then undoDelete restores it with its sets", async () => {
    const { ctx, we, set } = await oneExercise();
    await removeExercise(ctx, we.id);
    expect(await getRow(ctx, "sets", set.id)).toBeNull();
    await undoDelete(ctx, "workout_exercises", we.id);
    expect(await getRow(ctx, "workout_exercises", we.id)).not.toBeNull();
    expect(await getRow(ctx, "sets", set.id)).not.toBeNull();
  });
});

describe("positions after undo", () => {
  it("delete the last set, add a set, undo: positions stay unique", async () => {
    const { ctx, we, set } = await oneExercise();
    const second = await addSet(ctx, we.id);
    await deleteSet(ctx, second.id);
    const third = await addSet(ctx, we.id);
    await undoDelete(ctx, "sets", second.id);
    const sets = await liveSets(ctx, we.id);
    expect(sets.map((s) => s.id)).toEqual([set.id, second.id, third.id]);
    expect(new Set(sets.map((s) => s.position)).size).toBe(3);
  });

  it("remove the last exercise, add one, undo: positions stay unique", async () => {
    const ctx = await testContext();
    const a = await addExercise(ctx, { name: "A" });
    const b = await addExercise(ctx, { name: "B" });
    const w = await active(ctx);
    await addExercises(ctx, w.id, [a.id, b.id]);
    const [, weB] = await liveExercises(ctx, w.id);
    await removeExercise(ctx, weB?.id ?? "");
    await addExercises(ctx, w.id, [a.id]);
    await undoDelete(ctx, "workout_exercises", weB?.id ?? "");
    const wes = await liveExercises(ctx, w.id);
    expect(wes.map((we) => we.exercise_id)).toEqual([a.id, b.id, a.id]);
    expect(new Set(wes.map((we) => we.position)).size).toBe(3);
  });
});

describe("moveExercise", () => {
  it("rewrites positions", async () => {
    const ctx = await testContext();
    const ids = [];
    for (const n of ["a", "b", "c"])
      ids.push((await addExercise(ctx, { name: n })).id);
    const w = await active(ctx);
    await addExercises(ctx, w.id, ids);
    const before = await liveExercises(ctx, w.id);
    await moveExercise(ctx, w.id, before[2]?.id ?? "", 0);
    const after = await liveExercises(ctx, w.id);
    expect(after.map((we) => [we.exercise_id, we.position])).toEqual([
      [ids[2], 0],
      [ids[0], 1],
      [ids[1], 2],
    ]);
  });
});

describe("finishing", () => {
  async function mixed() {
    const ctx = await testContext();
    const a = await addExercise(ctx, { name: "A" });
    const b = await addExercise(ctx, { name: "B" });
    const w = await active(ctx);
    await addExercises(ctx, w.id, [a.id, b.id]);
    const [weA, weB] = await liveExercises(ctx, w.id);
    if (weA === undefined || weB === undefined) throw new Error("setup");
    const [a1] = await liveSets(ctx, weA.id);
    await updateSet(ctx, a1?.id ?? "", { reps: 5 });
    await setDone(ctx, a1?.id ?? "", true);
    const a2 = await addSet(ctx, weA.id);
    await setDone(ctx, a2.id, false);
    const deletedNotDone = await addSet(ctx, weA.id);
    await deleteSet(ctx, deletedNotDone.id);
    return { ctx, w, weA, weB, a1, a2 };
  }

  it("countNotDone counts only live not-done sets", async () => {
    const { ctx, w } = await mixed();
    // a2 in A, the empty set in B
    expect(await countNotDone(ctx, w.id)).toBe(2);
  });

  it("finishRemovingNotDone keeps done sets, removes the rest and empty exercises, ends the workout", async () => {
    const { ctx, w, weA, weB, a1, a2 } = await mixed();
    await finishRemovingNotDone(ctx, w.id);
    expect((await getRow(ctx, "workouts", w.id))?.ended_at).not.toBeNull();
    expect(await getRow(ctx, "sets", a1?.id ?? "")).not.toBeNull();
    expect(await getRow(ctx, "sets", a2.id)).toBeNull();
    expect(await getRow(ctx, "workout_exercises", weA.id)).not.toBeNull();
    expect(await getRow(ctx, "workout_exercises", weB.id)).toBeNull();
  });

  it("removeNotDone removes not-done sets and emptied exercises without ending the workout", async () => {
    const { ctx, w, weA, weB, a1, a2 } = await mixed();
    await removeNotDone(ctx, w.id);
    expect((await getRow(ctx, "workouts", w.id))?.ended_at).toBeNull();
    expect(await getRow(ctx, "sets", a1?.id ?? "")).not.toBeNull();
    expect(await getRow(ctx, "sets", a2.id)).toBeNull();
    expect(await getRow(ctx, "workout_exercises", weA.id)).not.toBeNull();
    expect(await getRow(ctx, "workout_exercises", weB.id)).toBeNull();
  });

  it("an exercise with a note is kept, without its not-done sets", async () => {
    const { ctx, w, weB } = await mixed();
    await updateRow(ctx, "workout_exercises", weB.id, {
      notes: "skipped, back tight",
    });
    await finishRemovingNotDone(ctx, w.id);
    expect((await getRow(ctx, "workout_exercises", weB.id))?.notes).toBe(
      "skipped, back tight",
    );
    expect(await liveSets(ctx, weB.id)).toEqual([]);
  });
});

describe("switching a card's unit", () => {
  async function card(
    ctx: DbContext,
    sets: { weight_value: number | null; weight_unit?: "kg" | "lb" }[],
  ) {
    const e = await addExercise(ctx);
    const w = await active(ctx);
    const we = await addWorkoutExercise(ctx, w.id, e.id);
    const rows = [];
    for (const [i, s] of sets.entries())
      rows.push(
        await addSetRow(ctx, we.id, {
          position: i,
          weight_unit: "kg",
          completed_at: null,
          ...s,
        }),
      );
    return { e, w, we, rows };
  }

  it("converts that card's sets only, done or not", async () => {
    const ctx = await testContext();
    const { e, w, we, rows } = await card(ctx, [
      { weight_value: 22.5 },
      { weight_value: 25 },
    ]);
    await setDone(ctx, rows[0]?.id ?? "", true);
    const other = await addWorkoutExercise(ctx, w.id, e.id);
    await addSetRow(ctx, other.id, { weight_value: 60, weight_unit: "kg" });
    const before = await getRow(ctx, "exercises", e.id);

    const previous = await switchCardUnit(ctx, we.id, "lb");

    expect(
      (await liveSets(ctx, we.id)).map((s) => [s.weight_value, s.weight_unit]),
    ).toEqual([
      [50, "lb"],
      [55, "lb"],
    ]);
    expect(
      (await liveSets(ctx, other.id)).map((s) => [
        s.weight_value,
        s.weight_unit,
      ]),
    ).toEqual([[60, "kg"]]);
    expect(await getRow(ctx, "exercises", e.id)).toEqual(before);
    expect(previous).toEqual([
      {
        id: rows[0]?.id,
        weight_value: 22.5,
        weight_unit: "kg",
        switched: { weight_value: 50, weight_unit: "lb" },
      },
      {
        id: rows[1]?.id,
        weight_value: 25,
        weight_unit: "kg",
        switched: { weight_value: 55, weight_unit: "lb" },
      },
    ]);
  });

  it("pull-ups: no load stays empty, added load converts", async () => {
    const ctx = await testContext();
    const { we } = await card(ctx, [
      { weight_value: null },
      { weight_value: 10 },
    ]);
    await switchCardUnit(ctx, we.id, "lb");
    expect(
      (await liveSets(ctx, we.id)).map((s) => [s.weight_value, s.weight_unit]),
    ).toEqual([
      [null, "lb"],
      [22, "lb"],
    ]);
  });

  it("deleted sets are left alone", async () => {
    // Its Undo toast is replaced by the switch's, so it can't come back.
    const ctx = await testContext();
    const { we, rows } = await card(ctx, [
      { weight_value: 20 },
      { weight_value: 20 },
    ]);
    const gone = rows[1]?.id ?? "";
    await deleteSet(ctx, gone);
    expect(await switchCardUnit(ctx, we.id, "lb")).toHaveLength(1);
    const row = await listRows(ctx, "sets", {
      where: { id: gone },
      includeDeleted: true,
    });
    expect(row[0]).toMatchObject({ weight_value: 20, weight_unit: "kg" });
  });

  it("switching to the unit it already has changes nothing", async () => {
    const ctx = await testContext();
    const { we, rows } = await card(ctx, [{ weight_value: 20 }]);
    expect(await switchCardUnit(ctx, we.id, "kg")).toEqual([]);
    expect((await getRow(ctx, "sets", rows[0]?.id ?? ""))?.updated_at).toBe(
      rows[0]?.updated_at,
    );
  });

  it("restoreSetWeights brings back the exact values", async () => {
    const ctx = await testContext();
    const { we, rows } = await card(ctx, [
      { weight_value: 5, weight_unit: "lb" },
    ]);
    const previous = await switchCardUnit(ctx, we.id, "kg");
    expect((await liveSets(ctx, we.id))[0]?.weight_value).toBe(2.5);
    await restoreSetWeights(ctx, we.id, previous);
    // Converting back would give 6 lb.
    expect(await getRow(ctx, "sets", rows[0]?.id ?? "")).toMatchObject({
      weight_value: 5,
      weight_unit: "lb",
    });
  });

  it("Undo after + Set brings the new set back too", async () => {
    const ctx = await testContext();
    const { we } = await card(ctx, [{ weight_value: 22.5 }]);
    const previous = await switchCardUnit(ctx, we.id, "lb");
    await addSet(ctx, we.id); // copies 50 lb
    await restoreSetWeights(ctx, we.id, previous);
    expect(
      (await liveSets(ctx, we.id)).map((s) => [s.weight_value, s.weight_unit]),
    ).toEqual([
      [22.5, "kg"],
      [22.5, "kg"],
    ]);
  });

  it("a weight edited after the switch converts back, not overwritten", async () => {
    const ctx = await testContext();
    const { we, rows } = await card(ctx, [{ weight_value: 22.5 }]);
    const previous = await switchCardUnit(ctx, we.id, "lb");
    await updateSet(ctx, rows[0]?.id ?? "", { weight_value: 60 });
    await restoreSetWeights(ctx, we.id, previous);
    expect(await getRow(ctx, "sets", rows[0]?.id ?? "")).toMatchObject({
      weight_value: 27,
      weight_unit: "kg",
    });
  });

  it("the next workout starts in the switched unit", async () => {
    const ctx = await testContext();
    const { e, w, we, rows } = await card(ctx, [{ weight_value: 22.5 }]);
    await setDone(ctx, rows[0]?.id ?? "", true);
    await switchCardUnit(ctx, we.id, "lb");
    await updateRow(ctx, "workouts", w.id, {
      ended_at: "2026-02-01T11:00:00.000Z",
    });
    const next = await addWorkout(ctx, {
      started_at: "2026-02-08T10:00:00.000Z",
      ended_at: null,
      local_date: "2026-02-08",
    });
    await addExercises(ctx, next.id, [e.id]);
    const [nextWe] = await liveExercises(ctx, next.id);
    expect(
      (await liveSets(ctx, nextWe?.id ?? "")).map((s) => [
        s.weight_value,
        s.weight_unit,
      ]),
    ).toEqual([[50, "lb"]]);
  });

  it("cardUnit: the last set's unit, else the card's default", () => {
    const set = (u: "kg" | "lb") => ({ weight_unit: u }) as never;
    expect(cardUnit({ sets: [set("kg"), set("lb")], unit: "kg" })).toBe("lb");
    expect(cardUnit({ sets: [], unit: "kg" })).toBe("kg");
  });
});

it.each([true, false])(
  "swaps in place with completed sets = %s",
  async (done) => {
    const ctx = await testContext();
    const a = await addExercise(ctx),
      b = await addExercise(ctx),
      c = await addExercise(ctx);
    await history(ctx, b.id, [{ weight_value: 42, reps: 7 }]);
    const w = await active(ctx);
    await addExercises(ctx, w.id, [a.id, c.id]);
    const [first] = await liveExercises(ctx, w.id);
    if (!first) throw Error();
    if (done) await addSetRow(ctx, first.id, { position: 1 });
    await swapExercise(ctx, first.id, b.id);
    const cards = await liveExercises(ctx, w.id);
    expect(cards.map((card) => card.exercise_id)).toEqual(
      done ? [a.id, b.id, c.id] : [b.id, c.id],
    );
    if (done) expect(await liveSets(ctx, first.id)).toHaveLength(1);
    expect(await liveSets(ctx, cards[done ? 1 : 0]?.id ?? "")).toMatchObject([
      { weight_value: 42, reps: 7, completed_at: null },
    ]);
  },
);

it("keeps groups scoped across reordering, copying and swaps without changing completed sets", async () => {
  const ctx = await testContext();
  const a = await addExercise(ctx),
    b = await addExercise(ctx),
    c = await addExercise(ctx);
  const w = await active(ctx);
  await addExercises(ctx, w.id, [a.id, b.id]);
  const [first, second] = await liveExercises(ctx, w.id);
  if (!first || !second) throw Error();
  await saveGroup(ctx, "workout_exercises", w.id, first.id, [
    first.id,
    second.id,
  ]);
  const [s1] = await liveSets(ctx, first.id),
    [s2] = await liveSets(ctx, second.id);
  if (!s1 || !s2) throw Error();
  for (const s of [s1, s2]) await updateSet(ctx, s.id, { reps: 8 });
  expect(await setDone(ctx, s1.id, true)).toMatchObject({
    next: s2.id,
    complete: false,
  });
  await moveExercise(ctx, w.id, second.id, 0);
  expect(await setDone(ctx, s2.id, true)).toMatchObject({
    ids: [s2.id, s1.id],
    complete: true,
  });
  await finishWorkout(ctx, w.id);
  const copy = await startFromWorkout(ctx, w.id, new Date(), "UTC");
  const [x, y] = await liveExercises(ctx, copy.id);
  if (!x || !y) throw Error();
  expect(x.group_id).toBeTruthy();
  expect(y.group_id).toBe(x.group_id);
  await swapExercise(ctx, x.id, c.id);
  const [replacement] = await liveExercises(ctx, copy.id);
  if (!replacement) throw Error();
  expect(replacement.group_id).toBe(y.group_id);
  await saveGroup(ctx, "workout_exercises", copy.id, y.id, []);
  expect(
    (await liveExercises(ctx, copy.id)).every((e) => e.group_id === null),
  ).toBe(true);
  expect((await liveExercises(ctx, w.id)).every((e) => !!e.group_id)).toBe(
    true,
  );
  expect((await liveSets(ctx, first.id))[0]?.completed_at).toBeTruthy();
});

it("merges a ramp without duplicate loads and keeps completed warm-ups on undo", async () => {
  const ctx = await testContext();
  const w = await active(ctx);
  const ex = await addExercise(ctx);
  const card = await addWorkoutExercise(ctx, w.id, ex.id);
  const original = await addSetRow(ctx, card.id, {
    set_type: "warmup",
    weight_value: 60,
    reps: 6,
  });
  const working = await addSetRow(ctx, card.id, {
    position: 1,
    weight_value: 100,
    reps: 8,
    completed_at: null,
  });
  const loads = [
    { weight: 40, reps: 8 },
    { weight: 60, reps: 5 },
    { weight: 80, reps: 3 },
  ];
  const ids = await addWarmups(ctx, card.id, "kg", loads);
  expect(ids).toHaveLength(2);
  expect(await addWarmups(ctx, card.id, "kg", loads)).toEqual([]);
  expect(await liveSets(ctx, card.id)).toMatchObject([
    {
      set_type: "warmup",
      weight_value: 40,
      reps: 8,
      rir: null,
      completed_at: null,
    },
    { id: original.id, reps: 6, completed_at: original.completed_at },
    { set_type: "warmup", weight_value: 80, reps: 3 },
    { id: working.id, weight_value: 100, reps: 8, completed_at: null },
  ]);
  await setDone(ctx, ids[0] ?? "", true);
  await undoWarmups(ctx, ids);
  expect((await liveSets(ctx, card.id)).map((s) => s.id)).toEqual([
    ids[0],
    original.id,
    working.id,
  ]);
});

it("keeps uneven warm-ups separate from the first working round", async () => {
  const ctx = await testContext();
  const w = await active(ctx);
  const a = await addExercise(ctx),
    b = await addExercise(ctx);
  await addExercises(ctx, w.id, [a.id, b.id]);
  const [one, two] = await liveExercises(ctx, w.id);
  if (!one || !two) throw Error();
  await saveGroup(ctx, "workout_exercises", w.id, one.id, [one.id, two.id]);
  const [work] = await liveSets(ctx, one.id),
    [partner] = await liveSets(ctx, two.id);
  if (!work || !partner) throw Error();
  const [warm] = await addWarmups(ctx, one.id, "kg", [{ weight: 40, reps: 8 }]);
  expect(await setDone(ctx, warm ?? "", true)).toBeNull();
  await updateSet(ctx, work.id, { reps: 5 });
  expect(await setDone(ctx, work.id, true)).toMatchObject({
    next: partner.id,
    complete: false,
  });
});
