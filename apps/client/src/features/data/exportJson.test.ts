import { SEED_EXERCISES } from "@reptile/exercise-data";
import { describe, expect, it } from "vitest";
import { insertRow, softDeleteRow } from "../../db/repository.ts";
import { seedExercises } from "../../db/seed.ts";
import { setSetting } from "../../db/settings.ts";
import {
  addExercise,
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../../db/test/helpers.ts";
import { MIGRATIONS } from "../../db/migrations.ts";
import { buildExport } from "./exportJson.ts";
import {
  contentCounts,
  ExportFileSchema,
  exportFileName,
  FORMAT_VERSION,
} from "./format.ts";

async function seeded() {
  const ctx = await testContext();
  await seedExercises(ctx, SEED_EXERCISES);
  return ctx;
}
const BENCH = SEED_EXERCISES.find((e) => e.slug === "barbell-bench-press")
  ?.id as string;

describe("JSON export", () => {
  it("does not silently omit an undecodable workout from a backup", async () => {
    const ctx = await testContext({ onInvalidRow: () => undefined });
    await addWorkout(ctx);
    await ctx.db.run("UPDATE workouts SET started_at = 'bad-time'");
    await expect(buildExport(ctx)).rejects.toThrow();
  });

  it("exports every table with tombstones and the format header", async () => {
    const ctx = await seeded();
    const w = await addWorkout(ctx);
    const we = await addWorkoutExercise(ctx, w.id, BENCH);
    await addSet(ctx, we.id);
    const r = await insertRow(ctx, "routines", {
      name: "Push",
      notes: null,
      position: 0,
    });
    await softDeleteRow(ctx, "routines", r.id);
    const file = await buildExport(ctx);
    expect(file.app).toBe("reptile");
    expect(file.format_version).toBe(FORMAT_VERSION);
    expect(FORMAT_VERSION).toBe(2);
    expect(file.schema_version).toBe(5);
    expect(file.data.routines.find((x) => x.id === r.id)?.deleted_at).not.toBe(
      null,
    );
    expect(file.data.exercises).toHaveLength(SEED_EXERCISES.length);
    expect(file.data.workouts).toHaveLength(1);
    expect(file.data.sets).toHaveLength(1);
    expect(() => ExportFileSchema.parse(file)).not.toThrow();
    expect(() =>
      ExportFileSchema.parse(JSON.parse(JSON.stringify(file))),
    ).not.toThrow();
  });

  it("omits deleted notes while keeping live notes and deletion markers", async () => {
    const ctx = await seeded();
    const w = await addWorkout(ctx, { notes: "private workout" });
    await addWorkoutExercise(ctx, w.id, BENCH, { notes: "private exercise" });
    const routine = await insertRow(ctx, "routines", {
      name: "Push",
      notes: "private routine",
      position: 0,
    });
    await softDeleteRow(ctx, "routines", routine.id);
    await softDeleteRow(ctx, "workouts", w.id);
    await addWorkout(ctx, { notes: "keep me" });
    const file = await buildExport(ctx);
    expect(JSON.stringify(file)).not.toContain("private");
    expect(file.data.workouts.find((row) => row.id === w.id)?.notes).toBeNull();
    expect(file.data.workouts.some((row) => row.notes === "keep me")).toBe(
      true,
    );
    expect(ExportFileSchema.safeParse(file).success).toBe(true);
  });

  it("excludes writes queued after a snapshot starts", async () => {
    const ctx = await seeded();
    const snapshot = buildExport(ctx);
    await addWorkout(ctx);
    expect((await snapshot).data.workouts).toHaveLength(0);
    expect((await buildExport(ctx)).data.workouts).toHaveLength(1);
  });

  it("leaves out device-local data", async () => {
    const ctx = await seeded();
    await setSetting(ctx, "last_backup_at", "2026-12-01T00:00:00.000Z");
    await setSetting(ctx, "weight_unit", "lb");
    const file = await buildExport(ctx);
    const keys = file.data.settings.map((s) => s.key);
    expect(keys).toContain("weight_unit");
    expect(keys).not.toContain("last_backup_at");
    expect(Object.keys(file.data).sort()).toEqual(
      [
        "exercises",
        "plans",
        "plan_routines",
        "routine_exercises",
        "routines",
        "sets",
        "settings",
        "workout_exercises",
        "workouts",
      ].sort(),
    );
  });

  it("a schema change comes with a decision about the format version", () => {
    // AGENT.md §5: every schema change needs the export format updated.
    // When a migration is added: if it changes an exported table, bump
    // FORMAT_VERSION and add an upgrade step in importJson's UPGRADES;
    // either way, update this pair.
    expect({
      schema: MIGRATIONS.at(-1)?.version,
      format: FORMAT_VERSION,
    }).toEqual({ schema: 5, format: 2 });
  });

  it("file names use the local date", () => {
    const at = new Date(2026, 11, 16, 23, 30);
    expect(exportFileName("json", at)).toBe("reptile-2026-12-16.json");
    expect(exportFileName("csv", at)).toBe("reptile-sets-2026-12-16.csv");
  });

  it("counts live content only", async () => {
    const ctx = await seeded();
    await addWorkout(ctx);
    const gone = await addWorkout(ctx);
    await softDeleteRow(ctx, "workouts", gone.id);
    await insertRow(ctx, "routines", {
      name: "Pull",
      notes: null,
      position: 0,
    });
    await addExercise(ctx, { is_custom: true, source: "user", name: "Mine" });
    expect(contentCounts((await buildExport(ctx)).data)).toEqual({
      workouts: 1,
      routines: 1,
      plans: 0,
      customExercises: 1,
    });
  });
});
