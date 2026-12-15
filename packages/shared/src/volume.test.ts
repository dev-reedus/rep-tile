import { describe, expect, test } from "vitest";
import { sessionVolumeKg } from "./volume.ts";
import { toKg } from "./units.ts";
import { mkSet } from "./test/fixtures.ts";

describe("sessionVolumeKg", () => {
  test("sums working, drop and failure sets, excluding warm-ups", () => {
    const sets = [
      mkSet({ set_type: "warmup", weight_value: 60, reps: 10 }),
      mkSet({ set_type: "working", weight_value: 100, reps: 5 }),
      mkSet({ set_type: "drop", weight_value: 80, reps: 8 }),
      mkSet({ set_type: "failure", weight_value: 70, reps: 6 }),
    ];
    expect(sessionVolumeKg(sets)).toBe(1560);
  });

  test("converts lb sets to kg", () => {
    const sets = [mkSet(), mkSet({ weight_value: 225, weight_unit: "lb" })];
    expect(sessionVolumeKg(sets)).toBeCloseTo(500 + toKg(225, "lb") * 5, 9);
  });

  test("ignores uncompleted, deleted and reps-null sets", () => {
    const sets = [
      mkSet(),
      mkSet({ completed_at: null }),
      mkSet({ deleted_at: "2026-12-15T11:00:00.000Z" }),
      mkSet({ reps: null }),
    ];
    expect(sessionVolumeKg(sets)).toBe(500);
  });

  test("a null weight contributes 0", () => {
    expect(sessionVolumeKg([mkSet({ weight_value: null, reps: 10 })])).toBe(0);
  });

  test("an empty session is 0", () => {
    expect(sessionVolumeKg([])).toBe(0);
  });

  test("assisted (negative) weight contributes 0", () => {
    expect(sessionVolumeKg([mkSet({ weight_value: -20, reps: 8 })])).toBe(0);
  });
});
