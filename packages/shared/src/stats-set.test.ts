import { describe, expect, test } from "vitest";
import { countsForStats } from "./stats-set.ts";
import { mkSet } from "./test/fixtures.ts";

describe("countsForStats", () => {
  test("a completed working set counts", () => {
    expect(countsForStats(mkSet())).toBe(true);
  });

  test.each(["drop", "failure"] as const)(
    "a completed %s set counts",
    (set_type) => {
      expect(countsForStats(mkSet({ set_type }))).toBe(true);
    },
  );

  test("a warm-up set does not count", () => {
    expect(countsForStats(mkSet({ set_type: "warmup" }))).toBe(false);
  });

  test("an uncompleted (prefilled) set does not count", () => {
    expect(countsForStats(mkSet({ completed_at: null }))).toBe(false);
  });

  test("a deleted set does not count", () => {
    expect(
      countsForStats(mkSet({ deleted_at: "2026-12-15T11:00:00.000Z" })),
    ).toBe(false);
  });

  test.each([null, 0])("reps %s does not count", (reps) => {
    expect(countsForStats(mkSet({ reps }))).toBe(false);
  });
});
