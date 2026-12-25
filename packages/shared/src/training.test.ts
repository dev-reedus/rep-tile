import { expect, it } from "vitest";
import { mkSet } from "./test/fixtures.ts";
import {
  muscleSets,
  trainingFrequency,
  trainingPeriod,
  workoutTotals,
} from "./training.ts";

it("uses Monday through Sunday across ISO year boundaries", () => {
  expect(trainingPeriod("2027-01-03", "week")).toEqual({
    start: "2026-12-28",
    end: "2027-01-04",
  });
  expect(trainingPeriod("2027-01-03", "week", 1).start).toBe("2027-01-04");
});
it("navigates calendar months without overflowing shorter months", () => {
  expect(trainingPeriod("2024-03-31", "month", -1)).toEqual({
    start: "2024-02-01",
    end: "2024-03-01",
  });
  expect(trainingPeriod("2024-12-31", "month", 1).start).toBe("2025-01-01");
});
it("counts each muscle once per set and gives primary precedence", () => {
  const totals = muscleSets([
    {
      exercise: {
        primary_muscles: ["chest", "chest", "triceps"],
        secondary_muscles: ["triceps", "front_delts", "front_delts"],
      },
      sets: [
        mkSet(),
        mkSet({ set_type: "failure" }),
        mkSet({ set_type: "warmup" }),
      ],
    },
    {
      exercise: {
        primary_muscles: ["front_delts"],
        secondary_muscles: ["triceps"],
      },
      sets: [mkSet({ set_type: "drop" }), mkSet({ completed_at: null })],
    },
  ]);
  expect(totals.get("chest")).toBe(2);
  expect(totals.get("front_delts")).toBe(2);
  expect(totals.get("triceps")).toBe(2.5);
});
it("includes completed timed sets in counts only and ignores deleted sets", () => {
  const sets = [
    mkSet({ weight_value: 10, reps: 5 }),
    mkSet({ reps: null, duration_sec: 20 }),
    mkSet({ deleted_at: "2026-01-01" }),
    mkSet({ set_type: "warmup", duration_sec: 30 }),
  ];
  expect(
    workoutTotals(
      { started_at: "2026-01-01T10:00:00Z", ended_at: "2026-01-01T10:45:00Z" },
      sets,
    ),
  ).toEqual({ setsDone: 2, volumeKg: 50, durationMs: 2700000 });
  expect(
    muscleSets([
      { exercise: { primary_muscles: ["abs"], secondary_muscles: [] }, sets },
    ]).get("abs"),
  ).toBe(2);
});

it("counts distinct training dates overall and per muscle", () => {
  const session = (local_date: string, secondary = true, warmup = false) => ({
    workout: { local_date },
    exercises: [
      {
        exercise: {
          primary_muscles: ["chest" as const],
          secondary_muscles: secondary ? ["triceps" as const] : [],
        },
        sets: [mkSet({ set_type: warmup ? "warmup" : "working" })],
      },
    ],
  });
  const result = trainingFrequency([
    session("2026-12-01"),
    session("2026-12-01"),
    session("2026-12-02", false),
    session("2026-12-03", true, true),
  ]);
  expect(result.days).toBe(2);
  expect(result.byMuscle.get("chest")).toBe(2);
  expect(result.byMuscle.get("triceps")).toBe(1);
});
