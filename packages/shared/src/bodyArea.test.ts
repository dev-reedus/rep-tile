import { describe, expect, it } from "vitest";
import { BODY_AREA_OF, BODY_AREAS, bodyAreas } from "./bodyArea.ts";
import { MuscleSchema, type Muscle } from "./schemas.ts";
import type { StatsSet } from "./stats-set.ts";

const set = (patch: Partial<StatsSet> = {}) =>
  ({
    deleted_at: null,
    completed_at: "2026-01-01T10:00:00.000Z",
    set_type: "working",
    weight_value: 50,
    weight_unit: "kg",
    reps: 5,
    duration_sec: null,
    ...patch,
  }) as StatsSet;
const entry = (muscles: Muscle[], n: number, patch?: Partial<StatsSet>) => ({
  exercise: { primary_muscles: muscles },
  sets: Array.from({ length: n }, () => set(patch)),
});

describe("bodyAreas", () => {
  it("every muscle has an area and every area has a muscle", () => {
    const used = MuscleSchema.options.map((m) => BODY_AREA_OF[m]);
    expect(new Set(used)).toEqual(new Set(BODY_AREAS));
  });

  it("lists every area trained, most sets first", () => {
    expect(
      bodyAreas([
        entry(["triceps"], 3),
        entry(["chest"], 2),
        entry(["front_delts"], 4),
        entry(["chest"], 3),
      ]),
    ).toEqual(["chest", "shoulders", "arms"]);
  });

  it("a set counts once per area, and for each area of its exercise", () => {
    // Lats and upper back are one area: 3 back sets, not 6, against 4.
    expect(
      bodyAreas([entry(["lats", "upper_back"], 3), entry(["quads"], 4)]),
    ).toEqual(["legs", "back"]);
    expect(
      bodyAreas([entry(["triceps", "chest"], 2), entry(["chest"], 1)]),
    ).toEqual(["chest", "arms"]);
  });

  it("ties keep the order trained", () => {
    expect(bodyAreas([entry(["abs"], 2), entry(["chest"], 2)])).toEqual([
      "core",
      "chest",
    ]);
  });

  it("ignores warm-ups and sets not done; counts timed sets", () => {
    expect(
      bodyAreas([
        entry(["chest"], 5, { set_type: "warmup" }),
        entry(["quads"], 5, { completed_at: null }),
        entry(["abs"], 1, { weight_value: null, reps: null, duration_sec: 60 }),
      ]),
    ).toEqual(["core"]);
  });

  it("is empty when nothing counts", () => {
    expect(bodyAreas([])).toEqual([]);
    expect(bodyAreas([entry(["chest"], 0), entry([], 3)])).toEqual([]);
  });
});
