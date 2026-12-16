import { describe, expect, test } from "vitest";
import { LB_TO_KG, convertWeight, fromKg, toKg } from "./units.ts";

describe("units", () => {
  test("1 lb is exactly 0.45359237 kg", () => {
    expect(LB_TO_KG).toBe(0.45359237);
  });

  test("toKg converts lb to kg", () => {
    expect(toKg(45, "lb")).toBeCloseTo(20.41165665, 9);
  });

  test("toKg leaves kg unchanged", () => {
    expect(toKg(100, "kg")).toBe(100);
  });

  test("fromKg round-trips lb", () => {
    expect(fromKg(toKg(45, "lb"), "lb")).toBeCloseTo(45, 9);
  });

  test("fromKg leaves kg unchanged", () => {
    expect(fromKg(80, "kg")).toBe(80);
  });
});

describe("convertWeight", () => {
  test("converts and rounds to 0.5 kg / 1 lb", () => {
    expect(convertWeight(22.5, "kg", "lb")).toBe(50);
    expect(convertWeight(100, "lb", "kg")).toBe(45.5);
    expect(convertWeight(1, "lb", "kg")).toBe(0.5);
    expect(convertWeight(10, "kg", "lb")).toBe(22);
  });

  test("same unit and no weight stay as they are", () => {
    expect(convertWeight(20.25, "kg", "kg")).toBe(20.25);
    expect(convertWeight(null, "kg", "lb")).toBe(null);
  });
});

describe("convertWeight edge cases", () => {
  test("a load never rounds away to nothing", () => {
    expect(convertWeight(0.5, "lb", "kg")).toBe(0.5);
    expect(convertWeight(-0.2, "kg", "lb")).toBe(-1);
  });

  test("zero stays a plain zero", () => {
    expect(Object.is(convertWeight(0, "kg", "lb"), 0)).toBe(true);
    expect(Object.is(convertWeight(-0, "lb", "kg"), 0)).toBe(true);
  });
});
