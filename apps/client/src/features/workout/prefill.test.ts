import type { WorkoutSet } from "@reptile/shared";
import { describe, expect, it } from "vitest";
import { initialSetsFor, nextSetFor } from "./prefill.ts";

const s = (p: Partial<WorkoutSet>): WorkoutSet =>
  ({
    set_type: "working",
    weight_value: 100,
    weight_unit: "kg",
    reps: 5,
    rir: 2,
    ...p,
  }) as WorkoutSet;

describe("initialSetsFor", () => {
  it("copies last time's sets without RIR", () => {
    expect(
      initialSetsFor(
        [s({ set_type: "warmup", weight_value: 60 }), s({})],
        "kg",
      ),
    ).toEqual([
      {
        set_type: "warmup",
        weight_value: 60,
        weight_unit: "kg",
        reps: 5,
        rir: null,
      },
      {
        set_type: "working",
        weight_value: 100,
        weight_unit: "kg",
        reps: 5,
        rir: null,
      },
    ]);
  });
  it("prefill keeps the source unit", () => {
    expect(initialSetsFor([s({ weight_unit: "lb" })], "kg")[0]).toMatchObject({
      weight_value: 100,
      weight_unit: "lb",
      reps: 5,
    });
  });
  it("caps at 10 sets", () => {
    expect(
      initialSetsFor(
        Array.from({ length: 14 }, () => s({})),
        "kg",
      ),
    ).toHaveLength(10);
  });
  it("no history gives one empty working set in the current unit", () => {
    expect(initialSetsFor([], "lb")).toEqual([
      {
        set_type: "working",
        weight_value: null,
        weight_unit: "lb",
        reps: null,
        rir: null,
      },
    ]);
  });
});

describe("nextSetFor", () => {
  it("copies the last set in this workout, RIR included", () => {
    expect(
      nextSetFor([], [s({}), s({ weight_value: 102.5, rir: 1 })], "kg"),
    ).toEqual({
      set_type: "working",
      weight_value: 102.5,
      weight_unit: "kg",
      reps: 5,
      rir: 1,
    });
  });
  it("with no sets yet, uses last time's set at the same position", () => {
    expect(
      nextSetFor([s({ weight_value: 80, weight_unit: "lb" })], [], "kg"),
    ).toMatchObject({
      weight_value: 80,
      weight_unit: "lb",
      rir: null,
    });
  });
  it("otherwise an empty working set in the current unit", () => {
    expect(nextSetFor([], [], "kg")).toEqual({
      set_type: "working",
      weight_value: null,
      weight_unit: "kg",
      reps: null,
      rir: null,
    });
  });
});
