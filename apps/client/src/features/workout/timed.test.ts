import { it, expect } from "vitest";
import { CATALOG } from "@reptile/exercise-data";
import {
  testContext,
  addWorkout,
  addWorkoutExercise,
  addExercise,
  addSet,
} from "../../db/test/helpers.ts";
import { syncCatalog } from "../../db/catalogSync.ts";
import { getRow } from "../../db/repository.ts";
import { buildExport } from "../data/exportJson.ts";
import { buildCsv } from "../data/exportCsv.ts";
import { importExport, readExport } from "../data/importJson.ts";
import { summarizeWorkout } from "../history/stats.ts";
import { copiedSetsFor } from "./prefill.ts";
import { setDone, updateSet } from "./actions.ts";
it("requires both measures for a run and keeps them through backup", async () => {
  const ctx = await testContext();
  await syncCatalog(ctx);
  const run = CATALOG.find((e) => e.slug === "run-treadmill");
  if (!run) throw Error("Missing run");
  const w = await addWorkout(ctx);
  const we = await addWorkoutExercise(ctx, w.id, run.id);
  const s = await addSet(ctx, we.id, {
    reps: null,
    weight_value: null,
    completed_at: null,
  });
  await updateSet(ctx, s.id, { duration_sec: 600 });
  await expect(setDone(ctx, s.id, true)).rejects.toThrow();
  await updateSet(ctx, s.id, { distance_m: 2000 });
  await setDone(ctx, s.id, true);
  const backup = readExport(JSON.stringify(await buildExport(ctx)));
  expect(backup.ok && backup.file.data.sets[0]).toMatchObject({
    duration_sec: 600,
    distance_m: 2000,
    reps: null,
  });
  if (!backup.ok) throw Error("Invalid backup");
  const restored = await testContext();
  expect((await importExport(restored, backup.file, "replace")).ok).toBe(true);
  expect(await getRow(restored, "sets", s.id)).toMatchObject({
    duration_sec: 600,
    distance_m: 2000,
    reps: null,
  });
  expect(await buildCsv(restored, "en")).toContain(",600,2000\r\n");
  await updateSet(ctx, s.id, { distance_m: null });
  expect((await getRow(ctx, "sets", s.id))?.completed_at).toBeNull();
});

it("a duration-only set counts in history, copies and never earns a strength record", async () => {
  const ctx = await testContext();
  await syncCatalog(ctx);
  const stretch = CATALOG.find((e) => e.tracking === "duration");
  if (!stretch) throw Error("Missing stretch");
  const w = await addWorkout(ctx);
  const we = await addWorkoutExercise(ctx, w.id, stretch.id);
  const s = await addSet(ctx, we.id, {
    duration_sec: 30,
    reps: null,
    weight_value: null,
    completed_at: null,
  });
  await setDone(ctx, s.id, true);
  const done = await getRow(ctx, "sets", s.id);
  const exercise = await getRow(ctx, "exercises", stretch.id);
  if (!done || !exercise) throw Error("Missing rows");
  expect(copiedSetsFor([done], "kg")[0]).toMatchObject({
    duration_sec: 30,
    reps: null,
  });
  const summary = summarizeWorkout(
    w,
    [{ exercise, sets: [done] }],
    new Map([
      [
        stretch.id,
        [{ workoutId: w.id, startedAt: w.started_at, sets: [done] }],
      ],
    ]),
  );
  expect(summary).toMatchObject({ setsDone: 1, volumeKg: 0, records: [] });
});

it.each([1, 2])(
  "imports a format %i diary without timed columns",
  async (version) => {
    const ctx = await testContext();
    const lift = await addExercise(ctx, { is_custom: true, source: "user" });
    const w = await addWorkout(ctx);
    const we = await addWorkoutExercise(ctx, w.id, lift.id);
    const set = await addSet(ctx, we.id);
    const file = await buildExport(ctx);
    for (const row of file.data.sets) {
      delete row.duration_sec;
      delete row.distance_m;
    }
    const raw = { ...file, format_version: version };
    const result = readExport(JSON.stringify(raw));
    expect(result.ok && result.file.format_version).toBe(4);
    if (!result.ok) throw Error("Invalid legacy backup");
    const restored = await testContext();
    expect((await importExport(restored, result.file, "merge")).ok).toBe(true);
    expect(await getRow(restored, "sets", set.id)).toMatchObject({
      reps: 5,
      duration_sec: null,
      distance_m: null,
    });
  },
);
