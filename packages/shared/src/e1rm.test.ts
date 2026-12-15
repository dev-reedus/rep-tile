import { describe, expect, test } from "vitest";
import { E1RM_MAX_REPS, e1rm, setE1rmKg } from "./e1rm.ts";
import { toKg } from "./units.ts";
import { mkSet } from "./test/fixtures.ts";

describe("e1rm", () => {
  test("Epley is the default", () => {
    expect(e1rm(100, 5)).toBeCloseTo(116.667, 3);
  });

  test("Brzycki", () => {
    expect(e1rm(100, 5, "brzycki")).toBeCloseTo(112.5, 9);
  });

  test("a single is its own 1RM, for both formulas", () => {
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(100, 1, "brzycki")).toBe(100);
  });

  test("12 reps is the upper limit", () => {
    expect(E1RM_MAX_REPS).toBe(12);
    expect(e1rm(100, 12)).toBeCloseTo(140, 9);
  });

  test("more than 12 reps gives null", () => {
    expect(e1rm(100, 13)).toBeNull();
    expect(e1rm(100, 13, "brzycki")).toBeNull();
  });

  test("zero or fewer reps gives null", () => {
    expect(e1rm(100, 0)).toBeNull();
  });

  test("zero or negative weight gives null", () => {
    expect(e1rm(0, 5)).toBeNull();
    expect(e1rm(-10, 5)).toBeNull();
  });
});

describe("setE1rmKg", () => {
  test("working set", () => {
    expect(setE1rmKg(mkSet(), "weighted")).toBeCloseTo(116.667, 3);
  });

  test("failure set counts", () => {
    expect(setE1rmKg(mkSet({ set_type: "failure" }), "weighted")).toBeCloseTo(
      116.667,
      3,
    );
  });

  test("converts lb to kg", () => {
    expect(
      setE1rmKg(mkSet({ weight_value: 225, weight_unit: "lb" }), "weighted"),
    ).toBeCloseTo(toKg(225, "lb") * (1 + 5 / 30), 9);
  });

  test("passes the formula through", () => {
    expect(setE1rmKg(mkSet(), "weighted", "brzycki")).toBeCloseTo(112.5, 9);
  });

  test("bodyweight exercises have no e1RM, even with added load", () => {
    expect(
      setE1rmKg(mkSet({ weight_value: 20, reps: 5 }), "bodyweight"),
    ).toBeNull();
  });

  test.each([
    ["drop set", { set_type: "drop" as const }],
    ["warm-up set", { set_type: "warmup" as const }],
    ["uncompleted set", { completed_at: null }],
    ["deleted set", { deleted_at: "2026-12-15T11:00:00.000Z" }],
    ["null weight", { weight_value: null }],
  ])("%s gives null", (_label, patch) => {
    expect(setE1rmKg(mkSet(patch), "weighted")).toBeNull();
  });
});
