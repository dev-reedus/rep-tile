import {
  CATALOG,
  CATALOG_VERSION,
  libraryRow,
  type CatalogExercise,
} from "@reptile/exercise-data";
import { describe, expect, it } from "vitest";
import { readExport } from "../features/data/importJson.ts";
import { buildExport } from "../features/data/exportJson.ts";
import { syncCatalog } from "./catalogSync.ts";
import { listOutbox } from "./outbox.ts";
import { getRow, softDeleteRow, updateRow } from "./repository.ts";
import { SETTING_IDS, getSetting } from "./settings.ts";
import { addExercise, testContext } from "./test/helpers.ts";

const [a, b] = CATALOG as [CatalogExercise, CatalogExercise];
const small = [a, b];
const renamed: CatalogExercise[] = [
  {
    ...a,
    names: { en: "Renamed", it: "Rinominato" },
    aliases: { en: ["New alias"], it: [] },
    equipment: "other",
    primary: ["calves"],
    secondary: [],
  },
  b,
];
const ids = async (ctx: Awaited<ReturnType<typeof testContext>>) =>
  (
    await ctx.db.all<{ id: string }>("SELECT id FROM exercises ORDER BY id")
  ).map((r) => r.id);

describe("syncCatalog", () => {
  it("inserts the whole catalog into an empty DB and stores the version", async () => {
    const ctx = await testContext();
    expect(await syncCatalog(ctx)).toBe("synced");
    expect(await ids(ctx)).toHaveLength(CATALOG.length);
    expect(await getRow(ctx, "exercises", a.id)).toMatchObject({
      name: a.names.en,
      aliases: [...a.aliases.en, a.names.it, ...a.aliases.it],
      source: "seed",
      is_custom: false,
      equipment: a.equipment,
      primary_muscles: a.primary,
      secondary_muscles: a.secondary,
      default_rest_sec: a.defaultRestSec,
      image_key: libraryRow(a, "").image_key,
    });
    expect(await getSetting(ctx, "catalog_version")).toBe(CATALOG_VERSION);
  });

  it("skips when the stored version is current or newer", async () => {
    const ctx = await testContext();
    await syncCatalog(ctx, small, 2);
    expect(await syncCatalog(ctx, renamed, 2)).toBe("skipped");
    expect(await syncCatalog(ctx, renamed, 1)).toBe("skipped");
    expect((await getRow(ctx, "exercises", a.id))?.name).toBe(a.names.en);
  });

  it("updates library fields but keeps the user's rest, bar and deletions", async () => {
    const ctx = await testContext();
    await syncCatalog(ctx, small, 1);
    await updateRow(ctx, "exercises", a.id, {
      default_rest_sec: 45,
      bar_weight_value: 15,
      bar_weight_unit: "kg",
    });
    await softDeleteRow(ctx, "exercises", b.id);
    const changedB = { ...b, names: { en: "B renamed", it: "B rinominato" } };
    expect(
      await syncCatalog(ctx, [renamed[0] as CatalogExercise, changedB], 2),
    ).toBe("synced");
    expect(await getRow(ctx, "exercises", a.id)).toMatchObject({
      name: "Renamed",
      aliases: ["New alias", "Rinominato"],
      equipment: "other",
      primary_muscles: ["calves"],
      secondary_muscles: [],
      default_rest_sec: 45,
      bar_weight_value: 15,
    });
    expect(await getRow(ctx, "exercises", b.id)).toBeNull();
    const deleted = await ctx.db.all<{
      deleted_at: string | null;
      name: string;
    }>("SELECT deleted_at, name FROM exercises WHERE id = ?", [b.id]);
    expect(deleted[0]?.deleted_at).not.toBeNull();
  });

  it("leaves custom exercises and removed library rows alone", async () => {
    const ctx = await testContext();
    await syncCatalog(ctx, small, 1);
    const custom = await addExercise(ctx, {
      name: "Mine",
      is_custom: true,
      source: "user",
    });
    await syncCatalog(ctx, [b], 2);
    expect((await getRow(ctx, "exercises", custom.id))?.name).toBe("Mine");
    expect((await getRow(ctx, "exercises", a.id))?.name).toBe(a.names.en);
  });

  it("writes nothing to the outbox and stays out of backups", async () => {
    const ctx = await testContext();
    await syncCatalog(ctx, small, 1);
    await syncCatalog(ctx, renamed, 2);
    expect(await listOutbox(ctx.db)).toEqual([]);
    const file = await buildExport(ctx);
    expect(
      file.data.settings.some((s) => s.id === SETTING_IDS.catalog_version),
    ).toBe(false);
  });
});

describe("syncCatalog with an unreadable stored version", () => {
  it("treats it as missing and syncs instead of failing boot", async () => {
    const ctx = await testContext();
    await syncCatalog(ctx, small, 1);
    await ctx.db.run("UPDATE settings SET value = ? WHERE id = ?", [
      "{not json",
      SETTING_IDS.catalog_version,
    ]);
    expect(await syncCatalog(ctx, renamed, 1)).toBe("synced");
    expect((await getRow(ctx, "exercises", a.id))?.name).toBe("Renamed");
  });
});

it("groups legacy muscles on custom rows and backup import without double counting", async () => {
  const ctx = await testContext();
  const custom = await addExercise(ctx, { is_custom: true, source: "user" });
  const legacy = {
    primary_muscles: ["shins", "ankles", "calves"],
    secondary_muscles: ["ankles", "neck", "traps"],
  };
  await ctx.db.run(
    "UPDATE exercises SET primary_muscles=?,secondary_muscles=? WHERE id=?",
    [
      JSON.stringify(legacy.primary_muscles),
      JSON.stringify(legacy.secondary_muscles),
      custom.id,
    ],
  );
  const expected = {
    primary_muscles: ["calves"],
    secondary_muscles: ["traps"],
  };
  expect(await getRow(ctx, "exercises", custom.id)).toMatchObject(expected);
  const file = await buildExport(ctx);
  expect(file.data.exercises[0]).toMatchObject(expected);
  const restored = readExport(
    JSON.stringify({
      ...file,
      data: { ...file.data, exercises: [{ ...custom, ...legacy }] },
    }),
  );
  expect(restored.ok && restored.file.data.exercises[0]).toMatchObject(
    expected,
  );
});

it("upgrades the legacy catalog without changing a saved movement or user defaults", async () => {
  const legacy = await import(
    "../../../../packages/exercise-data/src/generated/catalog.json",
    { with: { type: "json" } }
  );
  const { addWorkout, addWorkoutExercise } = await import("./test/helpers.ts");
  const { timedMode, CATALOG_BY_ID } = await import("@reptile/exercise-data");
  const run = legacy.default.find((e) => e.slug === "run");
  const bench = legacy.default.find((e) => e.slug === "barbell-bench-press");
  if (!run || !bench) throw Error("missing legacy exercise");
  const ctx = await testContext();
  await syncCatalog(ctx, legacy.default, 3);
  const w = await addWorkout(ctx);
  const item = await addWorkoutExercise(ctx, w.id, run.id);
  await updateRow(ctx, "exercises", bench.id, { default_rest_sec: 45 });
  expect(await syncCatalog(ctx)).toBe("synced");
  expect(CATALOG_BY_ID.has(run.id)).toBe(false);
  expect(timedMode(run.id)).toBe("distance_duration");
  expect(await getRow(ctx, "workout_exercises", item.id)).toMatchObject({
    exercise_id: run.id,
  });
  expect(await getRow(ctx, "exercises", run.id)).toMatchObject({ name: "Run" });
  expect(await getRow(ctx, "exercises", bench.id)).toMatchObject({
    default_rest_sec: 45,
  });
  expect(await syncCatalog(ctx)).toBe("skipped");
});
