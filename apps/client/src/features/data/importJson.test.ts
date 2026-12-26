import { CATALOG } from "@reptile/exercise-data";
import { describe, expect, it } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { listOutbox } from "../../db/outbox.ts";
import { getActiveWorkout } from "../../db/queries.ts";
import {
  getRow,
  insertRow,
  softDeleteRow,
  updateRow,
} from "../../db/repository.ts";
import { syncCatalog } from "../../db/catalogSync.ts";
import { getSetting, setSetting } from "../../db/settings.ts";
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
  saveProgression,
} from "../routines/actions.ts";
import { finishWorkout, startEmptyWorkout } from "../workout/startWorkout.ts";
import { finishRemovingNotDone } from "../workout/actions.ts";
import { buildExport } from "./exportJson.ts";
import { FORMAT_VERSION, type ExportFile } from "./format.ts";
import { hasUserData, importExport, readExport } from "./importJson.ts";

const BENCH = CATALOG.find((e) => e.slug === "barbell-bench-press")
  ?.id as string;

async function seeded() {
  const ctx = await testContext();
  await syncCatalog(ctx);
  return ctx;
}

/** A finished workout with one bench exercise and `sets` sets. */
async function logWorkout(ctx: DbContext, sets = 1) {
  const w = await addWorkout(ctx);
  const we = await addWorkoutExercise(ctx, w.id, BENCH);
  const ss = [];
  for (let i = 0; i < sets; i++)
    ss.push(await addSet(ctx, we.id, { position: i }));
  return { w, we, sets: ss };
}

/** Moves a test clock forward (one second per call). */
const advance = (ctx: DbContext, ticks = 100) => {
  for (let i = 0; i < ticks; i++) ctx.now();
};

/** Writes the file through text, as a real import does. */
const roundTrip = (file: ExportFile): ExportFile => {
  const read = readExport(JSON.stringify(file));
  if (!read.ok) throw new Error(read.error);
  return read.file;
};

/** Everything but the export time, for comparing two phones. */
const content = async (ctx: DbContext) => (await buildExport(ctx)).data;

async function merge(into: DbContext, file: ExportFile) {
  const r = await importExport(into, roundTrip(file), "merge");
  expect(r.ok).toBe(true);
  return r;
}

describe("readExport", () => {
  it("restores progression and imports legacy routine targets with progression off", async () => {
    const ctx = await seeded();
    const r = await createRoutine(ctx, "Push");
    await addRoutineExercises(ctx, r.id, [BENCH]);
    const [row] = (await content(ctx)).routine_exercises;
    if (!row) throw Error("missing exercise");
    const patch = {
      target_reps_min: 6,
      target_reps_max: 8,
      progression_step: 1.25,
    };
    await saveProgression(ctx, row.id, patch);
    const file = await buildExport(ctx);
    const other = await seeded();
    await merge(other, file);
    expect(await getRow(other, "routine_exercises", row.id)).toMatchObject(
      patch,
    );
    for (const item of file.data.routine_exercises)
      delete item.progression_step;
    const legacy = readExport(
      JSON.stringify({ ...file, format_version: 3, schema_version: 8 }),
    );
    if (!legacy.ok) throw Error(legacy.error);
    const fresh = await seeded();
    await merge(fresh, legacy.file);
    expect(await getRow(fresh, "routine_exercises", row.id)).toMatchObject({
      ...patch,
      progression_step: null,
    });
  });

  it("bad files are refused with a reason", async () => {
    expect(readExport("{")).toEqual({ ok: false, error: "not_json" });
    expect(readExport("{}")).toEqual({ ok: false, error: "not_reptile" });
    expect(readExport("[1,2]")).toEqual({ ok: false, error: "not_reptile" });
    const a = await seeded();
    const { sets } = await logWorkout(a);
    const file = await buildExport(a);
    expect(
      readExport(
        JSON.stringify({ ...file, format_version: FORMAT_VERSION + 1 }),
      ),
    ).toEqual({ ok: false, error: "newer_version" });
    const bad = structuredClone(file);
    const set = bad.data.sets.find((s) => s.id === sets[0]?.id);
    if (set) set.reps = -1;
    expect(readExport(JSON.stringify(bad))).toEqual({
      ok: false,
      error: "invalid",
    });
  });

  it("a live row whose parent isn't in the file is invalid", async () => {
    const a = await seeded();
    const { we } = await logWorkout(a);
    const file = structuredClone(await buildExport(a));
    file.data.workout_exercises = file.data.workout_exercises.filter(
      (x) => x.id !== we.id,
    );
    expect(readExport(JSON.stringify(file))).toEqual({
      ok: false,
      error: "invalid",
    });
  });

  it.each([finishWorkout, finishRemovingNotDone])(
    "round-trips %s after a clock rollback and resists stale Merge",
    async (finish) => {
      const ctx = await testContext();
      let time = "2026-03-01T10:00:00.000Z";
      ctx.now = () => time;
      const workout = await startEmptyWorkout(ctx, new Date(time), "UTC");
      const before = await buildExport(ctx);
      time = "2026-03-01T09:59:00.000Z";
      await finish(ctx, workout.id);
      const saved = await getRow(ctx, "workouts", workout.id);
      expect(saved?.ended_at).toBe(workout.started_at);
      expect(Date.parse(saved?.updated_at ?? "")).toBeGreaterThan(
        Date.parse(workout.updated_at),
      );
      const restored = await testContext();
      await merge(restored, await buildExport(ctx));
      await merge(restored, before);
      expect(await getActiveWorkout(restored)).toBeNull();
      expect((await getRow(restored, "workouts", workout.id))?.ended_at).toBe(
        workout.started_at,
      );
    },
  );

  it("a stale backup cannot restore sets removed at finish after clock rollback", async () => {
    const ctx = await testContext();
    const workout = await startEmptyWorkout(ctx, new Date(ctx.now()), "UTC");
    const e = await addExercise(ctx);
    const we = await addWorkoutExercise(ctx, workout.id, e.id);
    const set = await addSet(ctx, we.id, { completed_at: null });
    const old = await buildExport(ctx);
    ctx.now = () => "2025-12-31T23:59:00.000Z";
    await finishRemovingNotDone(ctx, workout.id);
    await merge(ctx, old);
    expect(await getRow(ctx, "workout_exercises", we.id)).toBeNull();
    expect(await getRow(ctx, "sets", set.id)).toBeNull();
  });

  it("rejects two active workouts but repairs old reversed timestamps", async () => {
    const ctx = await seeded();
    await addWorkout(ctx, { ended_at: null });
    await addWorkout(ctx, { ended_at: null });
    const file = await buildExport(ctx);
    expect(readExport(JSON.stringify(file)).ok).toBe(false);
    const first = file.data.workouts[0];
    if (!first) throw new Error("missing workout");
    first.ended_at = "2025-01-01T10:00:00.000Z";
    const repaired = roundTrip(file);
    expect(repaired.data.workouts[0]?.ended_at).toBe(first.started_at);
    expect(repaired.data.workouts[1]?.ended_at).toBeNull();
  });

  it("rejects live children of deleted workouts but allows retired exercises", async () => {
    const ctx = await seeded();
    await logWorkout(ctx);
    const file = await buildExport(ctx);
    const exercise = file.data.exercises.find((e) => e.id === BENCH);
    const workout = file.data.workouts[0];
    if (!exercise || !workout) throw new Error("missing rows");
    exercise.deleted_at = ctx.now();
    expect(readExport(JSON.stringify(file)).ok).toBe(true);
    workout.deleted_at = ctx.now();
    expect(readExport(JSON.stringify(file)).ok).toBe(false);
  });

  it("rejects repeated settings", async () => {
    const ctx = await seeded();
    await setSetting(ctx, "theme", "dark");
    const file = await buildExport(ctx);
    const setting = file.data.settings[0];
    if (!setting) throw new Error("missing setting");
    file.data.settings.push({ ...setting });
    expect(readExport(JSON.stringify(file)).ok).toBe(false);
  });

  it.each(["merge", "replace"] as const)(
    "recovers workouts and keeps local values for invalid preferences on %s",
    async (mode) => {
      const source = await testContext();
      const w = await addWorkout(source);
      await setSetting(source, "theme", "unknown");
      await setSetting(source, "plates", "bad");
      await setSetting(source, "language", "it");
      const target = await testContext();
      await setSetting(target, "theme", "light");
      await setSetting(target, "plates", { kg: [], lb: [] });
      const result = await importExport(
        target,
        roundTrip(await buildExport(source)),
        mode,
      );
      expect(result).toMatchObject({ ok: true, skippedSettings: 2 });
      expect(await getSetting(target, "theme")).toBe("light");
      expect(await getSetting(target, "plates")).toEqual({ kg: [], lb: [] });
      expect(await getSetting(target, "language")).toBe("it");
      expect(await getRow(target, "workouts", w.id)).not.toBeNull();
    },
  );

  it("a setting whose id doesn't match its key is invalid", async () => {
    const a = await seeded();
    await setSetting(a, "weight_unit", "lb");
    const file = structuredClone(await buildExport(a));
    const s = file.data.settings[0];
    if (s) s.id = "01a277b5-0000-7000-8000-000000000000";
    expect(readExport(JSON.stringify(file))).toEqual({
      ok: false,
      error: "invalid",
    });
  });
});

describe("hasUserData", () => {
  it("counts live workouts, routines and custom exercises only", async () => {
    const ctx = await seeded();
    expect(await hasUserData(ctx)).toBe(false);
    const w = await addWorkout(ctx);
    expect(await hasUserData(ctx)).toBe(true);
    await softDeleteRow(ctx, "workouts", w.id);
    expect(await hasUserData(ctx)).toBe(false);
    await insertRow(ctx, "routines", {
      name: "Push",
      notes: null,
      position: 0,
    });
    expect(await hasUserData(ctx)).toBe(true);
    const other = await seeded();
    await addExercise(other, { is_custom: true, source: "user", name: "Mine" });
    expect(await hasUserData(other)).toBe(true);
  });
});

describe("importExport — merge", () => {
  it("an empty phone takes the file as is", async () => {
    const a = await seeded();
    await logWorkout(a, 3);
    await insertRow(a, "routines", { name: "Push", notes: "x", position: 0 });
    const mine = await addExercise(a, {
      is_custom: true,
      source: "user",
      name: "Mine",
    });
    await updateRow(a, "exercises", BENCH, {
      bar_weight_value: 15,
      bar_weight_unit: "kg",
    });
    await setSetting(a, "plates_unit", "lb");
    const b = await seeded();
    const r = await merge(b, await buildExport(a));
    expect(r).toEqual({
      ok: true,
      counts: { workouts: 1, routines: 1, plans: 0, customExercises: 1 },
    });
    expect(await content(b)).toEqual(await content(a));
    expect((await getRow(b, "exercises", mine.id))?.name).toBe("Mine");
  });

  it("merging the same file twice changes nothing", async () => {
    const a = await seeded();
    await logWorkout(a, 2);
    const b = await seeded();
    await logWorkout(b);
    const file = await buildExport(a);
    await merge(b, file);
    const before = await content(b);
    const outbox = await listOutbox(b.db);
    await merge(b, file);
    expect(await content(b)).toEqual(before);
    expect(await listOutbox(b.db)).toEqual(outbox);
  });

  it("newer wins per row, both ways", async () => {
    const a = await seeded();
    const { sets } = await logWorkout(a, 2);
    const [s1, s2] = sets;
    if (s1 === undefined || s2 === undefined) throw new Error("no sets");
    const b = await seeded();
    await merge(b, await buildExport(a));
    // s1: the file edits first, the phone later. s2: the other way round.
    await updateRow(a, "sets", s1.id, { reps: 6 });
    await updateRow(b, "sets", s2.id, { reps: 7 });
    advance(b, 100);
    await updateRow(b, "sets", s1.id, { reps: 10 });
    advance(a, 300);
    await updateRow(a, "sets", s2.id, { reps: 14 });
    await merge(b, await buildExport(a));
    expect((await getRow(b, "sets", s1.id))?.reps).toBe(10);
    expect((await getRow(b, "sets", s2.id))?.reps).toBe(14);
  });

  it("a newer tombstone deletes the workout and its sets", async () => {
    const a = await seeded();
    const { w, we, sets } = await logWorkout(a, 2);
    const b = await seeded();
    await merge(b, await buildExport(a));
    // The phone touches a set first; the file deletes the workout later.
    await updateRow(b, "sets", (sets[0] as { id: string }).id, { reps: 9 });
    advance(a, 100);
    await softDeleteRow(a, "workouts", w.id);
    await merge(b, await buildExport(a));
    expect(await getRow(b, "workouts", w.id)).toBe(null);
    expect(await getRow(b, "workout_exercises", we.id)).toBe(null);
    for (const s of sets) expect(await getRow(b, "sets", s.id)).toBe(null);
  });

  it("a deleted parent wins over a newer live child", async () => {
    const a = await seeded();
    const { w, sets } = await logWorkout(a, 1);
    const b = await seeded();
    await merge(b, await buildExport(a));
    await softDeleteRow(a, "workouts", w.id);
    // The phone edits the set after the file's delete: the set is newer,
    // but its workout is gone, so it goes too.
    advance(b, 100);
    await updateRow(b, "sets", (sets[0] as { id: string }).id, { reps: 9 });
    await merge(b, await buildExport(a));
    expect(await getRow(b, "workouts", w.id)).toBe(null);
    expect(await getRow(b, "sets", (sets[0] as { id: string }).id)).toBe(null);
  });

  it("a child whose parent exists nowhere fails and changes nothing", async () => {
    const a = await seeded();
    const { we } = await logWorkout(a, 1);
    const b = await seeded();
    await logWorkout(b);
    const file = structuredClone(await buildExport(a));
    file.data.workout_exercises = file.data.workout_exercises.filter(
      (x) => x.id !== we.id,
    );
    const before = await content(b);
    const outbox = await listOutbox(b.db);
    expect(await importExport(b, file, "merge")).toEqual({
      ok: false,
      error: "missing_parent",
    });
    expect(await content(b)).toEqual(before);
    expect(await listOutbox(b.db)).toEqual(outbox);
  });

  it("a broken row already on the phone doesn't block an import", async () => {
    const a = await seeded();
    await logWorkout(a);
    const b = await seeded();
    const { we } = await logWorkout(b);
    // A set left behind by an old bug: its workout exercise is gone.
    await b.db.run("DELETE FROM workout_exercises WHERE id = ?", [we.id]);
    const r = await importExport(b, roundTrip(await buildExport(a)), "merge");
    expect(r.ok).toBe(true);
  });

  it("the result counts what the phone now has", async () => {
    const a = await seeded();
    await logWorkout(a);
    const b = await seeded();
    await logWorkout(b);
    const file = await buildExport(a);
    const counts = { workouts: 2, routines: 0, plans: 0, customExercises: 0 };
    expect(await merge(b, file)).toEqual({ ok: true, counts });
    expect(await merge(b, file)).toEqual({ ok: true, counts });
  });

  it("an unfinished workout in the file becomes the workout in progress", async () => {
    const a = await seeded();
    const w = await addWorkout(a, { ended_at: null });
    const b = await seeded();
    await merge(b, await buildExport(a));
    expect((await getActiveWorkout(b))?.id).toBe(w.id);
  });

  it("is blocked during a workout", async () => {
    const a = await seeded();
    await logWorkout(a);
    const b = await seeded();
    await addWorkout(b, { ended_at: null });
    const before = await content(b);
    expect(
      await importExport(b, roundTrip(await buildExport(a)), "merge"),
    ).toEqual({ ok: false, error: "workout_in_progress" });
    expect(await content(b)).toEqual(before);
  });

  it("never touches the last backup time", async () => {
    const a = await seeded();
    await setSetting(a, "last_backup_at", "2026-01-01T00:00:00.000Z");
    const b = await seeded();
    await setSetting(b, "last_backup_at", "2025-06-01T00:00:00.000Z");
    await merge(b, await buildExport(a));
    expect(await getSetting(b, "last_backup_at")).toBe(
      "2025-06-01T00:00:00.000Z",
    );
  });
});

describe("importExport — replace", () => {
  it("makes the phone match the file, keeping the library and device settings", async () => {
    const a = await seeded();
    const { w } = await logWorkout(a, 2);
    await setSetting(a, "weight_unit", "lb");
    const file = structuredClone(await buildExport(a));
    // An older backup: one library exercise missing, no plates unit.
    const missing = CATALOG[0]?.id as string;
    file.data.exercises = file.data.exercises.filter((e) => e.id !== missing);

    const b = await seeded();
    const extra = await logWorkout(b, 1);
    const routine = await insertRow(b, "routines", {
      name: "Mine",
      notes: null,
      position: 0,
    });
    const custom = await addExercise(b, {
      is_custom: true,
      source: "user",
      name: "Custom",
    });
    await setSetting(b, "plates_unit", "kg");
    await setSetting(b, "plates", { kg: [], lb: [] });
    await setSetting(b, "language", "it");
    await setSetting(b, "theme", "light");
    await setSetting(
      b,
      "backup_reminder_dismissed_at",
      "2025-06-02T00:00:00.000Z",
    );
    await setSetting(b, "last_backup_at", "2025-06-01T00:00:00.000Z");
    // The phone also added a set to a workout the file has.
    await merge(b, file);
    expect(await getSetting(b, "theme")).toBe("light");
    const phoneSet = await addSet(
      b,
      (await content(b)).workout_exercises.find((x) => x.workout_id === w.id)
        ?.id as string,
      { position: 5 },
    );

    const at = b.now();
    const r = await importExport(b, roundTrip(file), "replace");
    expect(r.ok).toBe(true);
    expect(await getRow(b, "workouts", extra.w.id)).toBe(null);
    expect(await getRow(b, "sets", extra.sets[0]?.id as string)).toBe(null);
    expect(await getRow(b, "sets", phoneSet.id)).toBe(null);
    expect(await getRow(b, "routines", routine.id)).toBe(null);
    expect(await getRow(b, "exercises", custom.id)).toBe(null);
    expect(await getRow(b, "exercises", missing)).not.toBe(null);
    expect(await getSetting(b, "weight_unit")).toBe("lb");
    for (const key of ["plates_unit", "plates", "language", "theme"] as const)
      expect(await getSetting(b, key)).toBeNull();
    expect(await getSetting(b, "backup_reminder_dismissed_at")).toBe(
      "2025-06-02T00:00:00.000Z",
    );
    expect(await getSetting(b, "last_backup_at")).toBe(
      "2025-06-01T00:00:00.000Z",
    );
    const imported = await getRow(b, "workouts", w.id);
    expect(imported).not.toBe(null);
    expect((imported?.updated_at ?? "") > at).toBe(true);
  });
});

describe("importExport — library fields", () => {
  it.each(["merge", "replace"] as const)(
    "%s keeps the bundled catalog's fields, not an old backup's",
    async (mode) => {
      const a = await seeded();
      const file = structuredClone(await buildExport(a));
      // An old backup: its library rows carry earlier catalog fields, newer
      // updated_at so Merge would take them.
      for (const e of file.data.exercises)
        if (e.id === BENCH)
          Object.assign(e, {
            name: "Old bench",
            aliases: ["old"],
            equipment: "other",
            primary_muscles: ["calves"],
            secondary_muscles: [],
            image_key: null,
            default_rest_sec: 42,
            updated_at: "2099-01-01T00:00:00.000Z",
          });
      const b = await seeded();
      const r = await importExport(b, roundTrip(file), mode);
      expect(r.ok).toBe(true);
      const lib = CATALOG.find((e) => e.id === BENCH);
      expect(await getRow(b, "exercises", BENCH)).toMatchObject({
        name: lib?.names.en,
        equipment: lib?.equipment,
        primary_muscles: lib?.primary,
        image_key: lib?.media?.mediaId,
        // The user's own field comes from the backup.
        default_rest_sec: 42,
      });
    },
  );
});

describe("large files", () => {
  it("2,000 workouts of 10 sets import in one go", async () => {
    const a = await seeded();
    const file = structuredClone(await buildExport(a));
    const t = "2026-01-10T10:00:00.000Z";
    const sync = (id: string) => ({
      id,
      created_at: t,
      updated_at: t,
      deleted_at: null,
      user_id: null,
    });
    const hex = (n: number, k: string) =>
      `0190a000-0000-7000-8${k}00-${n.toString(16).padStart(12, "0")}`;
    for (let i = 0; i < 2000; i++) {
      file.data.workouts.push({
        ...sync(hex(i, "1")),
        started_at: t,
        ended_at: "2026-01-10T11:00:00.000Z",
        local_date: "2026-01-10",
        timezone: "Europe/Rome",
        routine_id: null,
        notes: null,
        title: null,
      });
      file.data.workout_exercises.push({
        ...sync(hex(i, "2")),
        workout_id: hex(i, "1"),
        exercise_id: BENCH,
        position: 0,
        notes: null,
        group_id: null,
      });
      for (let j = 0; j < 10; j++)
        file.data.sets.push({
          ...sync(hex(i * 10 + j, "3")),
          workout_exercise_id: hex(i, "2"),
          position: j,
          set_type: "working",
          weight_value: 100,
          weight_unit: "kg",
          reps: 5,
          rir: null,
          completed_at: t,
        });
    }
    const b = await seeded();
    const started = performance.now();
    const r = await importExport(b, roundTrip(file), "merge");
    expect(r).toEqual({
      ok: true,
      counts: { workouts: 2000, routines: 0, plans: 0, customExercises: 0 },
    });
    expect((await content(b)).sets).toHaveLength(20000);
    expect(performance.now() - started).toBeLessThan(10000);
  }, 30000);
});
