import { describe, expect, test } from "vitest";
import { ZodError } from "zod";
import { IntegrityError, NotFoundError } from "./errors.ts";
import { listOutbox } from "./outbox.ts";
import {
  getRow,
  insertRow,
  listRows,
  putRows,
  softDeleteRow,
  updateRow,
} from "./repository.ts";
import {
  addExercise,
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "./test/helpers.ts";

describe("insertRow", () => {
  test("fills sync columns and round-trips JSON and boolean columns", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx, { is_custom: true });
    expect(ex.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(ex.created_at).toBe(ex.updated_at);
    expect(ex.deleted_at).toBeNull();
    expect(ex.user_id).toBeNull();

    expect(await getRow(ctx, "exercises", ex.id)).toEqual(ex);
    const raw = await ctx.db.all("SELECT is_custom, aliases FROM exercises");
    expect(raw).toEqual([{ is_custom: 1, aliases: '["Panca piana"]' }]);
  });

  test("records one outbox entry", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    expect(await listOutbox(ctx.db)).toEqual([
      {
        table_name: "exercises",
        row_id: ex.id,
        op: "upsert",
        created_at: ex.updated_at,
      },
    ]);
  });

  test("invalid input throws ZodError and writes nothing", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const w = await addWorkout(ctx);
    const we = await addWorkoutExercise(ctx, w.id, ex.id);
    const before = await listOutbox(ctx.db);
    await expect(addSet(ctx, we.id, { reps: -1 })).rejects.toThrow(ZodError);
    expect(await listRows(ctx, "sets")).toEqual([]);
    expect(await listOutbox(ctx.db)).toEqual(before);
  });

  test("a failure mid-write leaves neither row nor outbox entry", async () => {
    const ctx = await testContext();
    await ctx.db.run("DROP TABLE sync_outbox");
    await expect(addExercise(ctx)).rejects.toThrow();
    expect(await ctx.db.all("SELECT id FROM exercises")).toEqual([]);
  });

  test("a routine exercise with min reps above max is rejected", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const r = await insertRow(ctx, "routines", {
      name: "Push",
      notes: null,
      position: 0,
    });
    await expect(
      insertRow(ctx, "routine_exercises", {
        routine_id: r.id,
        exercise_id: ex.id,
        position: 0,
        target_sets: 3,
        target_reps_min: 12,
        target_reps_max: 8,
        rest_sec: 90,
        group_id: null,
      }),
    ).rejects.toThrow(ZodError);
  });
});

describe("integrity", () => {
  test("a child under a missing parent is rejected", async () => {
    const ctx = await testContext();
    await expect(
      addSet(ctx, "019b0000-0000-7000-8000-000000000000"),
    ).rejects.toThrow(IntegrityError);
  });

  test("a child under a deleted parent is rejected", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const w = await addWorkout(ctx);
    const we = await addWorkoutExercise(ctx, w.id, ex.id);
    await softDeleteRow(ctx, "workout_exercises", we.id);
    await expect(addSet(ctx, we.id)).rejects.toThrow(IntegrityError);
  });

  test("updating a missing or deleted row throws NotFoundError", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    await softDeleteRow(ctx, "exercises", ex.id);
    await expect(
      updateRow(ctx, "exercises", ex.id, { name: "X" }),
    ).rejects.toThrow(NotFoundError);
    await expect(
      updateRow(ctx, "exercises", "019b0000-0000-7000-8000-000000000000", {
        name: "X",
      }),
    ).rejects.toThrow(NotFoundError);
  });
});

describe("updateRow", () => {
  test("bumps updated_at and collapses the outbox entry", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const updated = await updateRow(ctx, "exercises", ex.id, {
      name: "Incline Bench",
    });
    expect(updated.name).toBe("Incline Bench");
    expect(updated.created_at).toBe(ex.created_at);
    expect(updated.updated_at > ex.updated_at).toBe(true);
    expect(await getRow(ctx, "exercises", ex.id)).toEqual(updated);
    expect(await listOutbox(ctx.db)).toEqual([
      {
        table_name: "exercises",
        row_id: ex.id,
        op: "upsert",
        created_at: updated.updated_at,
      },
    ]);
  });
});

describe("softDeleteRow", () => {
  test("insert then delete leaves one delete entry", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    await softDeleteRow(ctx, "exercises", ex.id);
    const outbox = await listOutbox(ctx.db);
    expect(outbox).toHaveLength(1);
    expect(outbox[0]?.op).toBe("delete");
    expect(await getRow(ctx, "exercises", ex.id)).toBeNull();
  });

  test("deleting an already-deleted row is a no-op", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    await softDeleteRow(ctx, "exercises", ex.id);
    const before = await listOutbox(ctx.db);
    const row = await getRow(ctx, "exercises", ex.id, { includeDeleted: true });
    await softDeleteRow(ctx, "exercises", ex.id);
    expect(await listOutbox(ctx.db)).toEqual(before);
    expect(
      await getRow(ctx, "exercises", ex.id, { includeDeleted: true }),
    ).toEqual(row);
  });

  test("deleting a missing row throws NotFoundError", async () => {
    const ctx = await testContext();
    await expect(
      softDeleteRow(ctx, "exercises", "019b0000-0000-7000-8000-000000000000"),
    ).rejects.toThrow(NotFoundError);
  });

  test("a workout cascades to its exercises and sets", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const w = await addWorkout(ctx);
    const we = await addWorkoutExercise(ctx, w.id, ex.id);
    const s1 = await addSet(ctx, we.id);
    const s2 = await addSet(ctx, we.id, { position: 1 });
    await softDeleteRow(ctx, "workouts", w.id);

    expect(await listRows(ctx, "workout_exercises")).toEqual([]);
    expect(await listRows(ctx, "sets")).toEqual([]);
    const deletes = (await listOutbox(ctx.db))
      .filter((e) => e.op === "delete")
      .map((e) => e.row_id)
      .sort();
    expect(deletes).toEqual([w.id, we.id, s1.id, s2.id].sort());
  });

  test("a routine cascades to its routine exercises", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const r = await insertRow(ctx, "routines", {
      name: "Push",
      notes: null,
      position: 0,
    });
    await insertRow(ctx, "routine_exercises", {
      routine_id: r.id,
      exercise_id: ex.id,
      position: 0,
      target_sets: 3,
      target_reps_min: 8,
      target_reps_max: 12,
      rest_sec: 90,
      group_id: null,
    });
    await softDeleteRow(ctx, "routines", r.id);
    expect(await listRows(ctx, "routine_exercises")).toEqual([]);
  });

  test("deleting an exercise does not touch past workouts", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const w = await addWorkout(ctx);
    const we = await addWorkoutExercise(ctx, w.id, ex.id);
    await softDeleteRow(ctx, "exercises", ex.id);
    expect(await listRows(ctx, "workout_exercises")).toEqual([we]);
    const kept = await getRow(ctx, "exercises", ex.id, {
      includeDeleted: true,
    });
    expect(kept?.name).toBe("Bench Press");
    expect(kept?.deleted_at).not.toBeNull();
  });
});

describe("listRows", () => {
  test("excludes deleted rows unless asked, and filters with where", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const w1 = await addWorkout(ctx);
    const w2 = await addWorkout(ctx);
    const a = await addWorkoutExercise(ctx, w1.id, ex.id);
    const b = await addWorkoutExercise(ctx, w1.id, ex.id, { position: 1 });
    await addWorkoutExercise(ctx, w2.id, ex.id);
    await softDeleteRow(ctx, "workout_exercises", b.id);

    expect(
      await listRows(ctx, "workout_exercises", {
        where: { workout_id: w1.id },
      }),
    ).toEqual([a]);
    const all = await listRows(ctx, "workout_exercises", {
      where: { workout_id: w1.id },
      includeDeleted: true,
    });
    expect(all.map((r) => r.id)).toEqual([a.id, b.id]);
  });

  test("rejects unknown columns", async () => {
    const ctx = await testContext();
    await expect(
      listRows(ctx, "exercises", {
        where: { ["name; DROP TABLE sets" as "name"]: "x" },
      }),
    ).rejects.toThrow(/column/i);
  });

  test("an undefined filter value is ignored", async () => {
    const ctx = await testContext();
    await addWorkout(ctx);
    expect(
      await listRows(ctx, "workouts", { where: { routine_id: undefined } }),
    ).toHaveLength(1);
  });

  test("an undecodable row is skipped and reported, not fatal", async () => {
    const reported: string[] = [];
    const ctx = await testContext({
      onInvalidRow: (table) => reported.push(table),
    });
    const good = await addExercise(ctx);
    const bad = await addExercise(ctx, { name: "Future" });
    await ctx.db.run(
      "UPDATE exercises SET equipment = 'hoverboard' WHERE id = ?",
      [bad.id],
    );
    expect((await listRows(ctx, "exercises")).map((e) => e.id)).toEqual([
      good.id,
    ]);
    expect(reported).toEqual(["exercises"]);
  });
});

describe("timestamps", () => {
  test("are normalized to millisecond ISO on write", async () => {
    const ctx = await testContext();
    const w = await addWorkout(ctx, {
      started_at: "2026-01-10T10:00:00Z",
      ended_at: "2026-01-10T11:00:00.5Z",
    });
    expect(w.started_at).toBe("2026-01-10T10:00:00.000Z");
    expect(w.ended_at).toBe("2026-01-10T11:00:00.500Z");
    expect(
      await ctx.db.all("SELECT started_at, ended_at FROM workouts"),
    ).toEqual([
      {
        started_at: "2026-01-10T10:00:00.000Z",
        ended_at: "2026-01-10T11:00:00.500Z",
      },
    ]);
    const updated = await updateRow(ctx, "workouts", w.id, {
      ended_at: "2026-01-10T12:00:00Z",
    });
    expect(updated.ended_at).toBe("2026-01-10T12:00:00.000Z");
  });

  test("mixed precision input still orders by real time", async () => {
    const ctx = await testContext();
    const later = await addWorkout(ctx, {
      started_at: "2026-01-10T10:00:00.500Z",
    });
    const earlier = await addWorkout(ctx, {
      started_at: "2026-01-10T10:00:00Z",
    });
    const ordered = await listRows(ctx, "workouts", { orderBy: "started_at" });
    expect(ordered.map((w) => w.id)).toEqual([earlier.id, later.id]);
  });
});

describe("atomicity at commit", () => {
  test("a failing COMMIT leaves neither row nor outbox entry", async () => {
    const ctx = await testContext({ failCommit: true });
    await expect(addExercise(ctx)).rejects.toThrow(/commit/i);
    expect(await ctx.db.all("SELECT id FROM exercises")).toEqual([]);
    expect(await listOutbox(ctx.db)).toEqual([]);
  });
});

describe("putRows", () => {
  test("keeps each row's own sync columns and records the changes", async () => {
    const ctx = await testContext();
    const kept = await addExercise(ctx);
    const row = {
      ...kept,
      id: "01a277b5-0000-7000-8000-0000000000aa",
      created_at: "2020-01-01T00:00:00.000Z",
      updated_at: "2020-02-01T00:00:00.000Z",
      deleted_at: "2020-02-01T00:00:00.000Z",
      name: "Old",
    };
    const changed = {
      ...kept,
      name: "Renamed",
      updated_at: "2030-01-01T00:00:00.000Z",
    };
    await ctx.db.transaction((tx) =>
      putRows(tx, "exercises", [row, changed], "2026-05-05T00:00:00.000Z"),
    );
    expect(
      await getRow(ctx, "exercises", row.id, { includeDeleted: true }),
    ).toEqual(row);
    expect(await getRow(ctx, "exercises", kept.id)).toEqual(changed);
    const outbox = await listOutbox(ctx.db);
    expect(outbox.find((e) => e.row_id === row.id)).toMatchObject({
      op: "delete",
      created_at: "2026-05-05T00:00:00.000Z",
    });
    expect(outbox.find((e) => e.row_id === kept.id)?.op).toBe("upsert");
  });

  test("an invalid row throws and writes nothing", async () => {
    const ctx = await testContext();
    const kept = await addExercise(ctx);
    await expect(
      ctx.db.transaction((tx) =>
        putRows(tx, "exercises", [{ ...kept, name: "" }], kept.updated_at),
      ),
    ).rejects.toThrow(ZodError);
    expect((await getRow(ctx, "exercises", kept.id))?.name).toBe(kept.name);
  });
});
