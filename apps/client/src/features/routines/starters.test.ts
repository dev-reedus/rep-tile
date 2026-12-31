import { CATALOG_BY_SLUG, isLoggable } from "@reptile/exercise-data";
import { describe, expect, it } from "vitest";
import en from "../../i18n/en.json";
import itLocale from "../../i18n/it.json";
import { STARTERS } from "./starters.ts";

describe("STARTERS", () => {
  it("keeps the original splits and offers strength and hypertrophy templates", () => {
    expect(Object.keys(STARTERS)).toEqual([
      "fullBody",
      "upperLower",
      "pushPullLegs",
      "fiveByFive",
      "phul",
      "phat",
      "dumbbell",
      "arnold",
      "bodyPart",
    ]);
    expect(Object.values(STARTERS).map((plan) => plan.length)).toEqual([
      1, 2, 3, 2, 4, 5, 1, 3, 5,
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

  it("names every plan and routine in both languages", () => {
    for (const locale of [en, itLocale]) {
      for (const [id, routines] of Object.entries(STARTERS)) {
        expect(locale).toHaveProperty(
          `routines.starters.${id}`,
          expect.any(String),
        );
        for (const routine of routines) {
          expect(locale).toHaveProperty(routine.nameKey, expect.any(String));
        }
      }
    }
  });

  it("uses only visible library exercises, with sets and reps in bounds", () => {
    for (const plan of Object.values(STARTERS)) {
      for (const routine of plan) {
        expect(routine.items.length).toBeGreaterThan(0);
        for (const item of routine.items) {
          const e = CATALOG_BY_SLUG.get(item.slug);
          expect(e, item.slug).toBeDefined();
          expect(e && isLoggable(e.tracking), item.slug).toBe(true);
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
      "movekit-dumbbell-seated-overhead-tricep-extension 2x12",
    ]);
  });
});
