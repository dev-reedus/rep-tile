import { describe, expect, test } from "vitest";
import { NotFoundError } from "./errors.ts";
import { listOutbox } from "./outbox.ts";
import { getRow, restoreRow, softDeleteRow } from "./repository.ts";
import {
  addExercise,
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "./test/helpers.ts";

async function setup() {
  const ctx = await testContext();
  const ex = await addExercise(ctx);
  const w = await addWorkout(ctx, { ended_at: null });
  const we = await addWorkoutExercise(ctx, w.id, ex.id);
  const a = await addSet(ctx, we.id, { position: 0 });
  const b = await addSet(ctx, we.id, { position: 1 });
  return { ctx, we, a, b };
}

describe("restoreRow", () => {
  test("restores a deleted set", async () => {
    const { ctx, a } = await setup();
    await softDeleteRow(ctx, "sets", a.id);
    await restoreRow(ctx, "sets", a.id);
    expect((await getRow(ctx, "sets", a.id))?.deleted_at).toBeNull();
  });

  test("restoring a workout exercise restores the sets deleted with it", async () => {
    const { ctx, we, a, b } = await setup();
    await softDeleteRow(ctx, "workout_exercises", we.id);
    await restoreRow(ctx, "workout_exercises", we.id);
    expect(await getRow(ctx, "workout_exercises", we.id)).not.toBeNull();
    expect(await getRow(ctx, "sets", a.id)).not.toBeNull();
    expect(await getRow(ctx, "sets", b.id)).not.toBeNull();
  });

  test("restores only children deleted with the row", async () => {
    const { ctx, we, a, b } = await setup();
    await softDeleteRow(ctx, "sets", a.id);
    await softDeleteRow(ctx, "workout_exercises", we.id);
    await restoreRow(ctx, "workout_exercises", we.id);
    expect(await getRow(ctx, "sets", a.id)).toBeNull();
    expect(await getRow(ctx, "sets", b.id)).not.toBeNull();
  });

  test("records upsert outbox entries and bumps updated_at", async () => {
    const { ctx, we, b } = await setup();
    await softDeleteRow(ctx, "workout_exercises", we.id);
    const deleted = await getRow(ctx, "sets", b.id, { includeDeleted: true });
    await restoreRow(ctx, "workout_exercises", we.id);
    const restored = await getRow(ctx, "sets", b.id);
    expect((restored?.updated_at ?? "") > (deleted?.updated_at ?? "")).toBe(
      true,
    );
    const ops = new Map(
      (await listOutbox(ctx.db)).map((e) => [e.row_id, e.op]),
    );
    expect(ops.get(we.id)).toBe("upsert");
    expect(ops.get(b.id)).toBe("upsert");
  });

  test("restoring a live row is a no-op", async () => {
    const { ctx, a } = await setup();
    const before = await getRow(ctx, "sets", a.id);
    await restoreRow(ctx, "sets", a.id);
    expect(await getRow(ctx, "sets", a.id)).toEqual(before);
  });

  test("a missing row throws NotFoundError", async () => {
    const { ctx } = await setup();
    await expect(
      restoreRow(ctx, "sets", "01a279ae-5bdd-79a7-b40b-000000000000"),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
