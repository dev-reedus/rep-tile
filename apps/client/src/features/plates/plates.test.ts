import { SEED_EXERCISES } from "@reptile/exercise-data";
import { describe, expect, it } from "vitest";
import { getRow } from "../../db/repository.ts";
import { seedExercises } from "../../db/seed.ts";
import { testContext } from "../../db/test/helpers.ts";
import { setSetting } from "../../db/settings.ts";
import {
  addPlate,
  getPlatesUnit,
  setPlatesUnit,
  exerciseBar,
  getPlateLists,
  removePlate,
  setExerciseBar,
  setPlateOn,
  stockFor,
} from "./plates.ts";

const weights = (list: { weight: number }[]) => list.map((p) => p.weight);
const BENCH = SEED_EXERCISES.find((e) => e.slug === "barbell-bench-press")
  ?.id as string;

describe("plate lists", () => {
  it("defaults when nothing is saved", async () => {
    const lists = await getPlateLists(await testContext());
    expect(weights(lists.kg)).toEqual([25, 20, 15, 10, 5, 2.5, 1.25]);
    expect(weights(lists.lb)).toEqual([45, 35, 25, 10, 5, 2.5]);
    expect([...lists.kg, ...lists.lb].every((p) => p.on && !p.custom)).toBe(
      true,
    );
  });

  it("switching a plate off keeps the other unit", async () => {
    const ctx = await testContext();
    await setPlateOn(ctx, "kg", 1.25, false);
    const lists = await getPlateLists(ctx);
    expect(lists.kg.find((p) => p.weight === 1.25)?.on).toBe(false);
    expect(lists.lb.every((p) => p.on)).toBe(true);
    expect(stockFor(lists, "kg").map((p) => p.weight)).toEqual([
      25, 20, 15, 10, 5, 2.5,
    ]);
  });

  it("adding a custom plate sorts it in; duplicates and bad values are refused", async () => {
    const ctx = await testContext();
    expect(await addPlate(ctx, "kg", 0.5)).toBe("added");
    const kg = (await getPlateLists(ctx)).kg;
    expect(kg.at(-1)).toEqual({ weight: 0.5, on: true, custom: true });
    expect(await addPlate(ctx, "kg", 0.5)).toBe("exists");
    expect(await addPlate(ctx, "kg", 20)).toBe("exists");
    for (const bad of [0, -1, 100, 1.255, Number.NaN])
      expect(await addPlate(ctx, "kg", bad)).toBe("invalid");
    expect(await addPlate(ctx, "lb", 1.25)).toBe("added");
    expect(weights((await getPlateLists(ctx)).lb)).toEqual([
      45, 35, 25, 10, 5, 2.5, 1.25,
    ]);
  });

  it("only custom plates can be removed", async () => {
    const ctx = await testContext();
    await addPlate(ctx, "kg", 0.5);
    await removePlate(ctx, "kg", 0.5);
    await removePlate(ctx, "kg", 20);
    expect(weights((await getPlateLists(ctx)).kg)).toEqual([
      25, 20, 15, 10, 5, 2.5, 1.25,
    ]);
  });
});

describe("bar per exercise", () => {
  it("is saved on the exercise and survives reseeding", async () => {
    const ctx = await testContext();
    await seedExercises(ctx, SEED_EXERCISES);
    const bench = async () => {
      const row = await getRow(ctx, "exercises", BENCH);
      if (row === null) throw new Error("no bench");
      return row;
    };
    expect(exerciseBar(await bench())).toBeNull();
    await setExerciseBar(ctx, BENCH, { value: 15, unit: "kg" });
    await seedExercises(ctx, SEED_EXERCISES);
    expect(exerciseBar(await bench())).toEqual({ value: 15, unit: "kg" });
    await setExerciseBar(ctx, BENCH, null);
    expect(exerciseBar(await bench())).toBeNull();
  });
});

describe("plates unit", () => {
  it("defaults to the app's unit", async () => {
    const ctx = await testContext();
    expect(await getPlatesUnit(ctx)).toBe("kg");
    await setSetting(ctx, "weight_unit", "lb");
    expect(await getPlatesUnit(ctx)).toBe("lb");
  });

  it("a chosen plates unit stays when the app unit changes", async () => {
    const ctx = await testContext();
    await setPlatesUnit(ctx, "lb");
    await setSetting(ctx, "weight_unit", "kg");
    expect(await getPlatesUnit(ctx)).toBe("lb");
  });
});
