import { SEED_EXERCISES } from "@reptile/exercise-data";
import { describe, expect, it } from "vitest";
import { STARTERS } from "./starters.ts";

const slugs = new Set(SEED_EXERCISES.map((e) => e.slug));

describe("STARTERS", () => {
  it("offers the three plans with 1, 2 and 3 routines", () => {
    expect(Object.keys(STARTERS)).toEqual([
      "fullBody",
      "upperLower",
      "pushPullLegs",
    ]);
    expect(STARTERS.fullBody.map((r) => r.nameKey)).toEqual([
      "routines.starters.fullBody",
    ]);
    expect(STARTERS.upperLower.map((r) => r.nameKey)).toEqual([
      "routines.starters.upper",
      "routines.starters.lower",
    ]);
    expect(STARTERS.pushPullLegs.map((r) => r.nameKey)).toEqual([
      "routines.starters.push",
      "routines.starters.pull",
      "routines.starters.legs",
    ]);
  });

  it("uses only seed exercises, with sets and reps in bounds", () => {
    for (const plan of Object.values(STARTERS)) {
      for (const routine of plan) {
        expect(routine.items.length).toBeGreaterThan(0);
        for (const item of routine.items) {
          expect(slugs.has(item.slug), item.slug).toBe(true);
          expect(item.sets).toBeGreaterThanOrEqual(1);
          expect(item.sets).toBeLessThanOrEqual(10);
          expect(item.reps).toBeGreaterThanOrEqual(1);
          expect(item.reps).toBeLessThanOrEqual(50);
        }
      }
    }
  });

  it("Push matches the plan", () => {
    expect(
      STARTERS.pushPullLegs[0]?.items.map(
        (i) => `${i.slug} ${String(i.sets)}x${String(i.reps)}`,
      ),
    ).toEqual([
      "barbell-bench-press 3x5",
      "overhead-press 3x8",
      "incline-dumbbell-press 2x10",
      "dumbbell-lateral-raise 3x15",
      "triceps-pushdown 2x12",
      "overhead-triceps-extension 2x12",
    ]);
  });
});
