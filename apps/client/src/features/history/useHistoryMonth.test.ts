import * as shared from "@reptile/shared";
import { describe, expect, it, vi } from "vitest";
import {
  addExercise,
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../../db/test/helpers.ts";
import { loadHistoryMonth, loadRecords } from "./useHistoryMonth.ts";

vi.mock("@reptile/shared", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@reptile/shared")>();
  return {
    ...actual,
    detectPrs: vi.fn(actual.detectPrs),
    prSetIds: vi.fn(actual.prSetIds),
  };
});

describe("History data", () => {
  it("works out records once per exercise, not once per row", async () => {
    const ctx = await testContext();
    const bench = await addExercise(ctx, { name: "Bench" });
    for (const [day, weight] of [
      [1, 100],
      [2, 105],
      [3, 102.5],
      [4, 110],
    ] as const) {
      const w = await addWorkout(ctx, {
        started_at: `2026-01-0${String(day)}T10:00:00.000Z`,
        ended_at: `2026-01-0${String(day)}T11:00:00.000Z`,
        local_date: `2026-01-0${String(day)}`,
      });
      const we = await addWorkoutExercise(ctx, w.id, bench.id);
      await addSet(ctx, we.id, { weight_value: weight, reps: 5 });
    }
    vi.mocked(shared.detectPrs).mockClear();
    vi.mocked(shared.prSetIds).mockClear();
    const january = { year: 2026, month: 1 };
    const { rows } = await loadHistoryMonth(ctx, january);
    const records = await loadRecords(ctx);
    expect(vi.mocked(shared.detectPrs)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(shared.prSetIds)).not.toHaveBeenCalled();
    // Newest first: 110 (record), 102.5, 105 (record), 100 (baseline).
    expect(rows.map((r) => records.get(r.workout.id)?.length ?? 0)).toEqual([
      1, 0, 1, 0,
    ]);
  });

  it("holds only the month's workouts, with their area and totals", async () => {
    const ctx = await testContext();
    const bench = await addExercise(ctx, { name: "Bench" });
    for (const day of [
      "2025-12-31",
      "2026-01-01",
      "2026-01-31",
      "2026-02-01",
    ]) {
      const w = await addWorkout(ctx, {
        started_at: `${day}T10:00:00.000Z`,
        ended_at: `${day}T10:00:00.000Z`,
        local_date: day,
      });
      await addSet(ctx, (await addWorkoutExercise(ctx, w.id, bench.id)).id);
    }
    const { rows, days } = await loadHistoryMonth(ctx, {
      year: 2026,
      month: 1,
    });
    expect(rows.map((r) => r.workout.local_date)).toEqual([
      "2026-01-31",
      "2026-01-01",
    ]);
    expect(rows[0]).toMatchObject({
      areas: ["chest"],
      totals: { durationMs: 0, setsDone: 1, volumeKg: 500 },
    });
    expect([...days.keys()].sort()).toEqual(["2026-01-01", "2026-01-31"]);
  });
});
