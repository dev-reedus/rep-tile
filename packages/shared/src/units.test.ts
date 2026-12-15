import { describe, expect, test } from "vitest";
import { LB_TO_KG, fromKg, toKg } from "./units.ts";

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
