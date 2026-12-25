import { expect, it } from "vitest";
import { warmupRamp } from "./warmups.ts";

it("rounds the ramp to the workout increments and reduces reps", () => {
  expect(warmupRamp(100, "kg", 2.5, null)).toEqual([
    { percent: 40, weight: 40, reps: 8 },
    { percent: 60, weight: 60, reps: 5 },
    { percent: 80, weight: 80, reps: 3 },
  ]);
  expect(warmupRamp(135, "lb", 5, null).map((s) => s.weight)).toEqual([
    55, 80, 110,
  ]);
});
it("respects the empty bar, plate availability and avoids duplicate or working loads", () => {
  const equipment = { bar: 20, unit: "kg" as const, plates: [{ weight: 10 }] };
  expect(warmupRamp(50, "kg", 2.5, equipment).map((s) => s.weight)).toEqual([
    20, 40,
  ]);
  expect(warmupRamp(20, "kg", 2.5, equipment)).toEqual([]);
  expect(
    warmupRamp(100, "lb", 5, { ...equipment, plates: [] }).map((s) => s.weight),
  ).toEqual([45]);
  expect(warmupRamp(5, "lb", 5, null)).toEqual([]);
  expect(warmupRamp(Infinity, "lb", 5, null)).toEqual([]);
});
