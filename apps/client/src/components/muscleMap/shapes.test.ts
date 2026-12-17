import { MuscleSchema } from "@reptile/shared";
import { describe, expect, it } from "vitest";
import { muscleAt, SHAPES, type View } from "./shapes.ts";

const ys = (view: View) =>
  SHAPES[view].flatMap((s) => s.points.map((p) => p[1]));

describe("muscle shapes", () => {
  it("every muscle is drawn", () => {
    const drawn = new Set(
      [...SHAPES.front, ...SHAPES.back].map((s) => s.muscle),
    );
    for (const m of MuscleSchema.options) expect(drawn).toContain(m);
  });

  it("front and back are the same height", () => {
    for (const view of ["front", "back"] as const) {
      expect(Math.min(...ys(view))).toBeCloseTo(0, 1);
      expect(Math.max(...ys(view))).toBeCloseTo(204, 0);
    }
  });
});

describe("muscleAt", () => {
  it("selects both sides of the new front regions", () => {
    for (const [x, y, muscle] of [
      [45.5, 26.5, "neck"],
      [37, 91, "hip_flexors"],
      [35, 61, "serratus"],
      [24, 174, "shins"],
      [22, 200, "ankles"],
    ] as const) {
      expect(muscleAt("front", x, y, 0)).toBe(muscle);
      expect(muscleAt("front", 100 - x, y, 0)).toBe(muscle);
    }
  });
  it("finds the muscle under the point", () => {
    expect(muscleAt("front", 60, 50)).toBe("chest");
    expect(muscleAt("back", 37, 59)).toBe("lats");
    expect(muscleAt("back", 63, 59)).toBe("lats");
  });

  it("a tap in a gap picks the nearest muscle", () => {
    // Just left of the front side delt's outer edge.
    expect(muscleAt("front", 19, 42)).toBe("side_delts");
  });

  it("between two muscles, the nearer one wins", () => {
    expect(muscleAt("front", 28, 46.5)).toBe("front_delts");
    expect(muscleAt("front", 29.5, 46.5)).toBe("chest");
  });

  it("just off a knee picks nothing", () => {
    expect(muscleAt("front", 72.5, 150)).toBe(null);
    expect(muscleAt("back", 30.5, 143)).toBe(null);
  });

  it("the head, knees and outside the body pick nothing", () => {
    expect(muscleAt("front", 50, 13)).toBe(null);
    expect(muscleAt("front", 32, 148)).toBe(null);
    expect(muscleAt("back", 50, 10)).toBe(null);
    expect(muscleAt("front", 5, 10)).toBe(null);
    expect(muscleAt("front", 19, 42, 0.5)).toBe(null);
  });
});
