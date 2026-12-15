import * as shared from "@reptile/shared";
import { describe, expect, it, vi } from "vitest";
import {
  addExercise,
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../../db/test/helpers.ts";
import { loadHistory } from "./useHistoryList.ts";

vi.mock("@reptile/shared", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@reptile/shared")>();
  return {
    ...actual,
    detectPrs: vi.fn(actual.detectPrs),
    prSetIds: vi.fn(actual.prSetIds),
  };
});

describe("loadHistory", () => {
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
      });
      const we = await addWorkoutExercise(ctx, w.id, bench.id);
      await addSet(ctx, we.id, { weight_value: weight, reps: 5 });
    }
    vi.mocked(shared.detectPrs).mockClear();
    vi.mocked(shared.prSetIds).mockClear();
    const history = await loadHistory(ctx, 30);
    expect(vi.mocked(shared.detectPrs)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(shared.prSetIds)).not.toHaveBeenCalled();
    // Newest first: 110 (record), 102.5, 105 (record), 100 (baseline).
    expect(history.rows.map((r) => r.summary.records.length)).toEqual([
      1, 0, 1, 0,
    ]);
  });
});
