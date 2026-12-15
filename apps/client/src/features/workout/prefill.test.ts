import type { WorkoutSet } from "@reptile/shared";
import { describe, expect, it } from "vitest";
import {
  copiedSetsFor,
  initialSetsFor,
  nextSetFor,
  routineSetsFor,
} from "./prefill.ts";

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

const brief = (
  sets: readonly {
    set_type: string;
    weight_value: number | null;
    reps: number | null;
    rir: number | null;
  }[],
) =>
  sets.map(
    (x) =>
      `${x.set_type} ${String(x.weight_value)}x${String(x.reps)} ${String(x.rir)}`,
  );

describe("routineSetsFor", () => {
  it("no history: the routine's sets, empty weight, the routine's reps", () => {
    expect(brief(routineSetsFor([], 3, 8, "lb"))).toEqual([
      "working nullx8 null",
      "working nullx8 null",
      "working nullx8 null",
    ]);
    expect(routineSetsFor([], 1, 8, "lb")[0]?.weight_unit).toBe("lb");
  });

  it("last time's warm-ups first, then exactly the target count", () => {
    const prev = [
      s({ set_type: "warmup", weight_value: 60, reps: 8 }),
      s({ weight_value: 100, reps: 5 }),
      s({ weight_value: 100, reps: 5 }),
    ];
    expect(brief(routineSetsFor(prev, 3, 8, "kg"))).toEqual([
      "warmup 60x8 null",
      "working 100x5 null",
      "working 100x5 null",
      "working 100x5 null",
    ]);
  });

  it("more sets last time than the target: only the first ones", () => {
    const prev = [1, 2, 3, 4].map((n) => s({ weight_value: 100 + n }));
    expect(brief(routineSetsFor(prev, 2, 8, "kg"))).toEqual([
      "working 101x5 null",
      "working 102x5 null",
    ]);
  });

  it("keeps last time's set types", () => {
    const prev = [
      s({ set_type: "failure" }),
      s({ set_type: "drop", weight_value: 70 }),
    ];
    expect(brief(routineSetsFor(prev, 2, 8, "kg"))).toEqual([
      "failure 100x5 null",
      "drop 70x5 null",
    ]);
  });
});

describe("copiedSetsFor", () => {
  it("copies only done sets, warm-ups included, in order, without RIR", () => {
    const done = "2026-01-01T10:00:00.000Z";
    const sets = [
      s({ set_type: "warmup", weight_value: 60, completed_at: done }),
      s({ weight_value: 100, completed_at: null }),
      s({ weight_value: 110, completed_at: done }),
    ];
    expect(brief(copiedSetsFor(sets, "kg"))).toEqual([
      "warmup 60x5 null",
      "working 110x5 null",
    ]);
  });

  it("nothing done: one empty set in the current unit", () => {
    expect(brief(copiedSetsFor([s({ completed_at: null })], "lb"))).toEqual([
      "working nullxnull null",
    ]);
  });
});
