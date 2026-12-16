import { describe, expect, it } from "vitest";
import type { Point } from "./progressData.ts";
import { defaultRange, inRange } from "./ranges.ts";

const now = new Date("2026-12-16T12:00:00Z");
const daysAgo = (n: number): Point => {
  const d = new Date(now.getTime() - n * 86_400_000);
  return {
    workoutId: `w${String(n)}`,
    startedAt: d.toISOString(),
    localDate: d.toISOString().slice(0, 10),
    value: 100,
  };
};

describe("inRange", () => {
  it("3 months is 91 days; 1 year 365; All keeps everything", () => {
    const pts = [
      daysAgo(400),
      daysAgo(365),
      daysAgo(92),
      daysAgo(91),
      daysAgo(1),
    ];
    expect(inRange(pts, "3m", now).map((p) => p.workoutId)).toEqual([
      "w91",
      "w1",
    ]);
    expect(inRange(pts, "1y", now).map((p) => p.workoutId)).toEqual([
      "w365",
      "w92",
      "w91",
      "w1",
    ]);
    expect(inRange(pts, "all", now)).toHaveLength(5);
  });
});

describe("defaultRange", () => {
  it("3 months with at least 2 recent points", () => {
    expect(defaultRange([daysAgo(200), daysAgo(10), daysAgo(3)], now)).toBe(
      "3m",
    );
  });
  it("All when the last 3 months have fewer than 2 points and older ones exist", () => {
    expect(defaultRange([daysAgo(200), daysAgo(150), daysAgo(3)], now)).toBe(
      "all",
    );
  });
  it("3 months when everything is recent, even a single point", () => {
    expect(defaultRange([daysAgo(3)], now)).toBe("3m");
    expect(defaultRange([], now)).toBe("3m");
  });
});
