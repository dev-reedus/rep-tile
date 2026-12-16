import { detectPrs } from "@reptile/shared";
import { describe, expect, test, vi } from "vitest";
import type { DbContext } from "./context.ts";
import { NotFoundError } from "./errors.ts";
import {
  getActiveWorkout,
  getAllExerciseHistories,
  getExerciseHistory,
  getPreviousPerformance,
  getWorkoutDetail,
  getWorkoutsDetail,
  listExercises,
  listFinishedWorkouts,
} from "./queries.ts";
import { softDeleteRow } from "./repository.ts";
import {
  addExercise,
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "./test/helpers.ts";

const day = (d: number, hour = 10) =>
  new Date(Date.UTC(2026, 0, d, hour)).toISOString();

/** A workout on day d with one exercise and sets of the given weights. */
async function session(
  ctx: DbContext,
  exerciseId: string,
  d: number,
  weights: number[],
  opts: { ended?: boolean } = {},
) {
  const w = await addWorkout(ctx, {
    started_at: day(d),
    ended_at: opts.ended === false ? null : day(d, 11),
    local_date: day(d).slice(0, 10),
  });
  const we = await addWorkoutExercise(ctx, w.id, exerciseId);
  const sets = [];
  for (const [i, weight] of weights.entries()) {
    sets.push(await addSet(ctx, we.id, { position: i, weight_value: weight }));
  }
  return { w, we, sets };
}

describe("getActiveWorkout", () => {
  test("null when every workout is finished", async () => {
    const ctx = await testContext();
    await addWorkout(ctx);
    expect(await getActiveWorkout(ctx)).toBeNull();
  });

  test("returns the open workout", async () => {
    const ctx = await testContext();
    await addWorkout(ctx);
    const open = await addWorkout(ctx, { started_at: day(11), ended_at: null });
    expect(await getActiveWorkout(ctx)).toEqual(open);
  });

  test("a deleted open workout is not active", async () => {
    const ctx = await testContext();
    const open = await addWorkout(ctx, { ended_at: null });
    await softDeleteRow(ctx, "workouts", open.id);
    expect(await getActiveWorkout(ctx)).toBeNull();
  });
});

describe("getWorkoutDetail", () => {
  test("exercises and sets in position order, deleted ones omitted", async () => {
    const ctx = await testContext();
    const bench = await addExercise(ctx);
    const squat = await addExercise(ctx, { name: "Squat" });
    const w = await addWorkout(ctx);
    const second = await addWorkoutExercise(ctx, w.id, squat.id, {
      position: 1,
    });
    const first = await addWorkoutExercise(ctx, w.id, bench.id, {
      position: 0,
    });
    const gone = await addWorkoutExercise(ctx, w.id, bench.id, { position: 2 });
    const s1 = await addSet(ctx, first.id, { position: 1 });
    const s0 = await addSet(ctx, first.id, { position: 0 });
    const deletedSet = await addSet(ctx, first.id, { position: 2 });
    await softDeleteRow(ctx, "sets", deletedSet.id);
    await softDeleteRow(ctx, "workout_exercises", gone.id);

    const detail = await getWorkoutDetail(ctx, w.id);
    expect(detail?.workout).toEqual(w);
    expect(detail?.exercises.map((e) => e.workoutExercise.id)).toEqual([
      first.id,
      second.id,
    ]);
    expect(detail?.exercises[0]?.sets.map((s) => s.id)).toEqual([s0.id, s1.id]);
    expect(detail?.exercises[1]?.sets).toEqual([]);
  });

  test("a missing workout gives null", async () => {
    const ctx = await testContext();
    expect(
      await getWorkoutDetail(ctx, "019b0000-0000-7000-8000-000000000000"),
    ).toBeNull();
  });
});

describe("getPreviousPerformance", () => {
  test("uses the latest finished earlier workout", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    await session(ctx, ex.id, 1, [90]);
    const last = await session(ctx, ex.id, 3, [100, 102.5]);
    const current = await session(ctx, ex.id, 5, [], { ended: false });
    const sets = await getPreviousPerformance(ctx, ex.id, current.w.id);
    expect(sets.map((s) => s.id)).toEqual(last.sets.map((s) => s.id));
  });

  test("ignores later workouts", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const earlier = await session(ctx, ex.id, 1, [90]);
    const current = await session(ctx, ex.id, 3, [], { ended: false });
    await session(ctx, ex.id, 5, [120]);
    const sets = await getPreviousPerformance(ctx, ex.id, current.w.id);
    expect(sets.map((s) => s.id)).toEqual(earlier.sets.map((s) => s.id));
  });

  test("skips an unfinished earlier workout", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const done = await session(ctx, ex.id, 1, [90]);
    await session(ctx, ex.id, 2, [95], { ended: false });
    const current = await session(ctx, ex.id, 3, [], { ended: false });
    const sets = await getPreviousPerformance(ctx, ex.id, current.w.id);
    expect(sets.map((s) => s.id)).toEqual(done.sets.map((s) => s.id));
  });

  test("skips an earlier workout with no completed sets of the exercise", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const done = await session(ctx, ex.id, 1, [90]);
    const skipped = await session(ctx, ex.id, 2, []);
    await addSet(ctx, skipped.we.id, { completed_at: null });
    const current = await session(ctx, ex.id, 3, [], { ended: false });
    const sets = await getPreviousPerformance(ctx, ex.id, current.w.id);
    expect(sets.map((s) => s.id)).toEqual(done.sets.map((s) => s.id));
  });

  test("includes completed warm-ups and excludes uncompleted sets", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const prev = await session(ctx, ex.id, 1, []);
    const warm = await addSet(ctx, prev.we.id, {
      position: 0,
      set_type: "warmup",
      weight_value: 60,
    });
    const work = await addSet(ctx, prev.we.id, { position: 1 });
    await addSet(ctx, prev.we.id, { position: 2, completed_at: null });
    const current = await session(ctx, ex.id, 3, [], { ended: false });
    const sets = await getPreviousPerformance(ctx, ex.id, current.w.id);
    expect(sets.map((s) => s.id)).toEqual([warm.id, work.id]);
  });

  test("merges the exercise appearing twice in that workout, in order", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const other = await addExercise(ctx, { name: "Row" });
    const prev = await session(ctx, ex.id, 1, [100]);
    await addWorkoutExercise(ctx, prev.w.id, other.id, { position: 1 });
    const again = await addWorkoutExercise(ctx, prev.w.id, ex.id, {
      position: 2,
    });
    const back = await addSet(ctx, again.id, { weight_value: 80 });
    const current = await session(ctx, ex.id, 3, [], { ended: false });
    const sets = await getPreviousPerformance(ctx, ex.id, current.w.id);
    expect(sets.map((s) => s.id)).toEqual([
      ...prev.sets.map((s) => s.id),
      back.id,
    ]);
  });

  test("partial tombstone: sets under a deleted workout are ignored", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const prev = await session(ctx, ex.id, 1, [100]);
    await ctx.db.run("UPDATE workouts SET deleted_at = ? WHERE id = ?", [
      day(2),
      prev.w.id,
    ]);
    const current = await session(ctx, ex.id, 3, [], { ended: false });
    expect(await getPreviousPerformance(ctx, ex.id, current.w.id)).toEqual([]);
  });

  test("falls through a tombstoned workout to an older live one", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const older = await session(ctx, ex.id, 1, [90]);
    const newer = await session(ctx, ex.id, 2, [100]);
    await ctx.db.run("UPDATE workouts SET deleted_at = ? WHERE id = ?", [
      day(3),
      newer.w.id,
    ]);
    const current = await session(ctx, ex.id, 4, [], { ended: false });
    const sets = await getPreviousPerformance(ctx, ex.id, current.w.id);
    expect(sets.map((s) => s.id)).toEqual(older.sets.map((s) => s.id));
  });

  test("no history gives []", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const current = await session(ctx, ex.id, 3, [], { ended: false });
    expect(await getPreviousPerformance(ctx, ex.id, current.w.id)).toEqual([]);
  });

  test("a missing current workout throws NotFoundError", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    await expect(
      getPreviousPerformance(
        ctx,
        ex.id,
        "019b0000-0000-7000-8000-000000000000",
      ),
    ).rejects.toThrow(NotFoundError);
  });
});

describe("getExerciseHistory", () => {
  test("one session per workout by start time, including the in-progress one", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const b = await session(ctx, ex.id, 3, [100]);
    const a = await session(ctx, ex.id, 1, [90]);
    const live = await session(ctx, ex.id, 5, [105], { ended: false });
    const history = await getExerciseHistory(ctx, ex.id);
    expect(history.map((s) => s.workoutId)).toEqual([
      a.w.id,
      b.w.id,
      live.w.id,
    ]);
    expect(history[0]?.startedAt).toBe(a.w.started_at);
    expect(history[2]?.sets.map((s) => s.id)).toEqual(
      live.sets.map((s) => s.id),
    );
  });

  test("the exercise twice in one workout is one session", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const s = await session(ctx, ex.id, 1, [100]);
    const again = await addWorkoutExercise(ctx, s.w.id, ex.id, { position: 1 });
    const extra = await addSet(ctx, again.id, { weight_value: 80 });
    const history = await getExerciseHistory(ctx, ex.id);
    expect(history).toHaveLength(1);
    expect(history[0]?.sets.map((x) => x.id)).toEqual([
      s.sets[0]?.id,
      extra.id,
    ]);
  });

  test("other exercises are not included", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const other = await addExercise(ctx, { name: "Squat" });
    await session(ctx, other.id, 1, [140]);
    expect(await getExerciseHistory(ctx, ex.id)).toEqual([]);
  });

  test("partial tombstones: sets under a deleted workout or workout exercise are excluded", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const kept = await session(ctx, ex.id, 1, [100]);
    const wGone = await session(ctx, ex.id, 2, [120]);
    const weGone = await session(ctx, ex.id, 3, [130]);
    await ctx.db.run("UPDATE workouts SET deleted_at = ? WHERE id = ?", [
      day(4),
      wGone.w.id,
    ]);
    await ctx.db.run(
      "UPDATE workout_exercises SET deleted_at = ? WHERE id = ?",
      [day(4), weGone.we.id],
    );
    const history = await getExerciseHistory(ctx, ex.id);
    expect(history.map((s) => s.workoutId)).toEqual([kept.w.id]);
  });

  test("feeds detectPrs", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    await session(ctx, ex.id, 1, [100]);
    const pr = await session(ctx, ex.id, 2, [105]);
    const events = detectPrs(await getExerciseHistory(ctx, ex.id), "weighted");
    expect(events.filter((e) => e.type === "max_weight")).toEqual([
      {
        type: "max_weight",
        workoutId: pr.w.id,
        setId: pr.sets[0]?.id,
        value: 105,
        previous: 100,
      },
    ]);
  });
});

describe("listExercises", () => {
  test("lists live exercises only", async () => {
    const ctx = await testContext();
    const a = await addExercise(ctx, { name: "A" });
    const b = await addExercise(ctx, { name: "B" });
    await softDeleteRow(ctx, "exercises", b.id);
    expect((await listExercises(ctx)).map((e) => e.id)).toEqual([a.id]);
  });
});

describe("listFinishedWorkouts", () => {
  test("lists finished workouts newest first, skipping deleted and in-progress", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const a = await session(ctx, ex.id, 1, [100]);
    const c = await session(ctx, ex.id, 3, [100]);
    const b = await session(ctx, ex.id, 2, [100]);
    const gone = await session(ctx, ex.id, 4, [100]);
    await softDeleteRow(ctx, "workouts", gone.w.id);
    await session(ctx, ex.id, 5, [100], { ended: false });
    const list = await listFinishedWorkouts(ctx, { limit: 10, offset: 0 });
    expect(list.map((w) => w.id)).toEqual([c.w.id, b.w.id, a.w.id]);
  });

  test("pages with limit and offset", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const ids = [];
    for (const d of [1, 2, 3, 4])
      ids.push((await session(ctx, ex.id, d, [1])).w.id);
    const page = await listFinishedWorkouts(ctx, { limit: 2, offset: 1 });
    expect(page.map((w) => w.id)).toEqual([ids[2], ids[1]]);
  });
});

describe("getAllExerciseHistories", () => {
  async function twoExercises() {
    const ctx = await testContext();
    const x = await addExercise(ctx, { name: "X" });
    const y = await addExercise(ctx, { name: "Y" });
    await session(ctx, x.id, 2, [100, 105]);
    await session(ctx, y.id, 1, [50]);
    await session(ctx, x.id, 1, [90]);
    await session(ctx, y.id, 3, [55], { ended: false });
    return { ctx, x, y };
  }

  test("groups every exercise's sessions like getExerciseHistory", async () => {
    const { ctx, x, y } = await twoExercises();
    const all = await getAllExerciseHistories(ctx);
    expect(all.get(x.id)).toEqual(await getExerciseHistory(ctx, x.id));
    expect(all.get(y.id)).toEqual(await getExerciseHistory(ctx, y.id));
    expect([...all.keys()].sort()).toEqual([x.id, y.id].sort());
  });

  test("loads all histories in one query", async () => {
    const { ctx } = await twoExercises();
    const spy = vi.spyOn(ctx.db, "all");
    await getAllExerciseHistories(ctx);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe("getWorkoutsDetail", () => {
  test("returns details in the given order and skips deleted", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const a = await session(ctx, ex.id, 1, [100, 105]);
    const b = await session(ctx, ex.id, 2, [110]);
    const gone = await session(ctx, ex.id, 3, [1]);
    await softDeleteRow(ctx, "workouts", gone.w.id);
    const details = await getWorkoutsDetail(ctx, [b.w.id, gone.w.id, a.w.id]);
    expect(details).toEqual([
      await getWorkoutDetail(ctx, b.w.id),
      await getWorkoutDetail(ctx, a.w.id),
    ]);
  });
});

describe("getWorkoutsDetail with many workouts", () => {
  test("stays under SQLite's 999 bound values per statement", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const ids: string[] = [];
    for (let i = 0; i < 1100; i++) {
      const w = await addWorkout(ctx);
      await addSet(ctx, (await addWorkoutExercise(ctx, w.id, ex.id)).id);
      ids.push(w.id);
    }
    // A driver that fails like SQLite builds limited to 999 variables.
    const limited: DbContext = {
      ...ctx,
      db: {
        ...ctx.db,
        all: (sql, params = []) =>
          params.length > 999
            ? Promise.reject(new Error("too many SQL variables"))
            : ctx.db.all(sql, params),
      },
    };
    const details = await getWorkoutsDetail(limited, ids);
    expect(details.map((d) => d.workout.id)).toEqual(ids);
    expect(details.every((d) => d.exercises[0]?.sets.length === 1)).toBe(true);
  }, 30000);
});
