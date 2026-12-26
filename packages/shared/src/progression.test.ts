import { describe, it, expect } from "vitest";
import { mkSet } from "./test/fixtures.ts";
import { progressionSets } from "./progression.ts";

const rule = {
  target_sets: 2,
  target_reps_min: 3,
  target_reps_max: 5,
  progression_step: 1.25,
};
describe("routine progression", () => {
  it("preserves units and warm-ups and ignores drops and extra sets", () => {
    const warm = mkSet({ set_type: "warmup", reps: 1 });
    const first = mkSet();
    const last = mkSet({
      set_type: "failure",
      reps: 7,
      weight_value: 200,
      weight_unit: "lb",
    });
    const next = progressionSets(rule, [
      warm,
      first,
      mkSet({ set_type: "drop", reps: 1 }),
      last,
      mkSet({ reps: 2 }),
    ]);
    expect(next.previous).toEqual([
      warm,
      { ...first, reps: 3, weight_value: 101.25 },
      { ...last, reps: 3, weight_value: 201.25 },
    ]);
  });
  it.each([
    { reps: 4 },
    { completed_at: null },
    { deleted_at: "2026-01-01" },
    { weight_value: null },
    { weight_value: 0 },
    { set_type: "warmup" as const },
    { set_type: "drop" as const },
  ])("holds the weight for a nonqualifying set %j", (patch) => {
    const first = mkSet();
    const next = progressionSets(rule, [first, mkSet(patch)]);
    expect(next.advance).toBe(false);
    expect(next.previous).toContainEqual(first);
  });
  it("requires a rule and all prescribed sets", () => {
    expect(progressionSets(rule, [mkSet()]).advance).toBe(false);
    expect(
      progressionSets({ ...rule, progression_step: null }, [mkSet(), mkSet()])
        .advance,
    ).toBe(false);
  });
});
