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
