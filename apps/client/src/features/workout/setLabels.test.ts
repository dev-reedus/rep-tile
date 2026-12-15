import type { WorkoutSet } from "@reptile/shared";
import { describe, expect, it } from "vitest";
import { formatLastLine, setLabels } from "./setLabels.ts";

const s = (p: Partial<WorkoutSet>): WorkoutSet =>
  ({
    set_type: "working",
    weight_value: 100,
    weight_unit: "kg",
    reps: 5,
    rir: null,
    ...p,
  }) as WorkoutSet;

describe("setLabels", () => {
  it("numbers working sets, W for warm-ups, D and F suffixes", () => {
    expect(
      setLabels([
        s({ set_type: "warmup" }),
        s({}),
        s({}),
        s({ set_type: "drop" }),
        s({ set_type: "failure" }),
      ]),
    ).toEqual(["W", "1", "2", "3D", "4F"]);
  });
});

describe("formatLastLine", () => {
  it("lists sets with a dot separator", () => {
    expect(
      formatLastLine(
        [s({}), s({}), s({ weight_value: 97.5, reps: 6 })],
        "kg",
        "weighted",
        "en",
      ),
    ).toBe("100×5 · 100×5 · 97.5×6");
  });
  it("adds the unit only where it differs from the current one", () => {
    expect(
      formatLastLine(
        [s({ weight_unit: "lb" }), s({ weight_value: 45 })],
        "kg",
        "weighted",
        "en",
      ),
    ).toBe("100 lb×5 · 45×5");
  });
  it("prefixes warm-ups and formats bodyweight", () => {
    expect(
      formatLastLine(
        [
          s({ set_type: "warmup", weight_value: null, reps: 8 }),
          s({ weight_value: 5, reps: 6 }),
        ],
        "kg",
        "bodyweight",
        "en",
      ),
    ).toBe("W BW×8 · +5×6");
  });
  it("shows a dash for a weighted set with no weight", () => {
    expect(
      formatLastLine([s({ weight_value: null })], "kg", "weighted", "en"),
    ).toBe("–×5");
  });
  it("uses locale decimals", () => {
    expect(
      formatLastLine([s({ weight_value: 32.5 })], "kg", "weighted", "it"),
    ).toBe("32,5×5");
  });
});

describe("other-unit bodyweight loads", () => {
  it("show their unit; BW never does", () => {
    expect(
      formatLastLine(
        [
          { set_type: "working", weight_value: 10, weight_unit: "lb", reps: 5 },
          {
            set_type: "working",
            weight_value: null,
            weight_unit: "lb",
            reps: 8,
          },
          { set_type: "working", weight_value: 5, weight_unit: "kg", reps: 6 },
        ],
        "kg",
        "bodyweight",
        "en",
      ),
    ).toBe("+10 lb×5 · BW×8 · +5×6");
  });
});
