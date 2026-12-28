import { historicalAliases, SEEDS_BY_ID } from "@reptile/exercise-data";
import {
  getAllExerciseHistories,
  getExerciseHistory,
  getPreviousPerformance,
} from "../../db/queries.ts";
import { syncCatalog, applyCatalog } from "../../db/catalogSync.ts";
import { isVisibleExercise } from "./useExercises.ts";
import { it, expect } from "vitest";
import {
  addExercise,
  addWorkout,
  addWorkoutExercise,
  addSet,
  testContext,
} from "../../db/test/helpers.ts";
import { getSetting } from "../../db/settings.ts";
import { softDeleteRow } from "../../db/repository.ts";
import { buildExport } from "../data/exportJson.ts";
import { exerciseUsage, toggleFavorite } from "./Shortcuts.tsx";

it("counts distinct finished sessions with completed live sets", async () => {
  const ctx = await testContext();
  const e = await addExercise(ctx);
  const workout = await addWorkout(ctx);
  const active = await addWorkout(ctx, {
    ended_at: null,
    started_at: "2026-03-01T10:00:00.000Z",
  });
  const logged = await addWorkoutExercise(ctx, workout.id, e.id);
  await addSet(ctx, logged.id);
  await addSet(ctx, logged.id, { position: 1 });
  await addSet(ctx, (await addWorkoutExercise(ctx, active.id, e.id)).id);
  expect((await exerciseUsage(ctx)).get(e.id)).toMatchObject({
    total: 1,
    last: workout.started_at,
  });
  await softDeleteRow(ctx, "workouts", workout.id);
  expect((await exerciseUsage(ctx)).size).toBe(0);
});

it("persists favorites in portable settings and supports removing a star", async () => {
  const ctx = await testContext();
  const e = await addExercise(ctx);
  await toggleFavorite(ctx, e.id);
  expect((await buildExport(ctx)).data.settings).toContainEqual(
    expect.objectContaining({ key: "favorite_exercises", value: [e.id] }),
  );
  await toggleFavorite(ctx, e.id);
  expect(await getSetting(ctx, "favorite_exercises")).toEqual([]);
});

it("combines equivalent IDs once per session and preserves raw workout links", async () => {
  const ctx = await testContext();
  const [old, id] = Array.from(historicalAliases)[0] ?? [];
  const seed = old && SEEDS_BY_ID.get(old);
  if (!seed || !id) throw Error("missing historical pair");
  await applyCatalog(ctx.db, [seed], ctx.now());
  await syncCatalog(ctx);
  const w = await addWorkout(ctx);
  const next = await addWorkout(ctx, {
    started_at: "2026-03-01T10:00:00.000Z",
    ended_at: null,
  });
  for (const [position, key] of [old, id].entries()) {
    const we = await addWorkoutExercise(ctx, w.id, key, { position });
    await addSet(ctx, we.id, { reps: position + 5 });
  }
  expect((await exerciseUsage(ctx)).get(id)?.total).toBe(1);
  const histories = await getAllExerciseHistories(ctx);
  expect([...histories.keys()]).toEqual([id]);
  for (const key of [old, id]) {
    expect(await getExerciseHistory(ctx, key)).toEqual(histories.get(id));
    expect(
      (await getPreviousPerformance(ctx, key, next.id)).map((s) => s.reps),
    ).toEqual([5, 6]);
  }
  expect(
    (await buildExport(ctx)).data.workout_exercises.map((e) => e.exercise_id),
  ).toContain(old);
  expect(isVisibleExercise({ id: old, is_custom: false }, new Set([old]))).toBe(
    false,
  );
});
