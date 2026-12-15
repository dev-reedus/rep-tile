import { SEED_EXERCISES, type SeedExercise } from "@reptile/exercise-data";
import { describe, expect, test } from "vitest";
import { listOutbox } from "./outbox.ts";
import { getRow, softDeleteRow, updateRow } from "./repository.ts";
import { seedExercises } from "./seed.ts";
import { testContext } from "./test/helpers.ts";

const first = SEED_EXERCISES[0] as SeedExercise;
const count = async (ctx: Awaited<ReturnType<typeof testContext>>) =>
  (await ctx.db.all("SELECT id FROM exercises")).length;

describe("seedExercises", () => {
  test("inserts the whole library into an empty DB", async () => {
    const ctx = await testContext();
    expect(await seedExercises(ctx, SEED_EXERCISES)).toBe(
      SEED_EXERCISES.length,
    );
    const row = await getRow(ctx, "exercises", first.id);
    expect(row).toMatchObject({
      name: first.names.en,
      source: "seed",
      is_custom: false,
      equipment: first.equipment,
      primary_muscles: first.primary,
      secondary_muscles: first.secondary,
      default_rest_sec: first.defaultRestSec,
      unit_override: null,
      image_key: null,
    });
    expect(row?.aliases).toEqual(
      expect.arrayContaining([
        ...first.aliases.en,
        first.names.it,
        ...first.aliases.it,
      ]),
    );
  });

  test("a second run inserts nothing", async () => {
    const ctx = await testContext();
    await seedExercises(ctx, SEED_EXERCISES);
    expect(await seedExercises(ctx, SEED_EXERCISES)).toBe(0);
    expect(await count(ctx)).toBe(SEED_EXERCISES.length);
  });

  test("never overwrites a changed row", async () => {
    const ctx = await testContext();
    await seedExercises(ctx, SEED_EXERCISES);
    await updateRow(ctx, "exercises", first.id, { default_rest_sec: 45 });
    await seedExercises(ctx, SEED_EXERCISES);
    expect((await getRow(ctx, "exercises", first.id))?.default_rest_sec).toBe(
      45,
    );
  });

  test("does not resurrect a deleted seed exercise", async () => {
    const ctx = await testContext();
    await seedExercises(ctx, SEED_EXERCISES);
    await softDeleteRow(ctx, "exercises", first.id);
    expect(await seedExercises(ctx, SEED_EXERCISES)).toBe(0);
    expect(await getRow(ctx, "exercises", first.id)).toBeNull();
  });

  test("adds no outbox entries", async () => {
    const ctx = await testContext();
    await seedExercises(ctx, SEED_EXERCISES);
    expect(await listOutbox(ctx.db)).toEqual([]);
  });

  test("adds only new ids when the library grows", async () => {
    const ctx = await testContext();
    await seedExercises(ctx, SEED_EXERCISES.slice(0, 10));
    expect(await seedExercises(ctx, SEED_EXERCISES)).toBe(
      SEED_EXERCISES.length - 10,
    );
  });
});
