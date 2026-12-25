import { describe, expect, test } from "vitest";
import { exerciseKindOf } from "./exercise-kind.ts";
import {
  detectPrs,
  recordsByReps,
  mergePrRecords,
  prSetIds,
  type PrEvent,
  type PrSession,
  type PrType,
} from "./prs.ts";
import type { StatsSet } from "./stats-set.ts";
import { toKg } from "./units.ts";
import { mkSet } from "./test/fixtures.ts";

let day = 0;
function session(...sets: StatsSet[]): PrSession {
  day += 1;
  const startedAt = new Date(Date.UTC(2026, 0, day, 10)).toISOString();
  return { workoutId: `w-${String(day)}`, startedAt, sets };
}
const kg = (weight_value: number, reps = 5): StatsSet =>
  mkSet({ weight_value, reps });
const ofType = (events: PrEvent[], type: PrType) =>
  events.filter((e) => e.type === type);

describe("detectPrs: weighted", () => {
  test("a heavier session sets a max_weight PR", () => {
    const s1 = session(kg(100));
    const s2 = session(kg(105, 3));
    const events = detectPrs([s1, s2], "weighted");
    expect(ofType(events, "max_weight")).toEqual([
      {
        type: "max_weight",
        workoutId: s2.workoutId,
        setId: s2.sets[0]?.id,
        value: 105,
        previous: 100,
      },
    ]);
  });

  test("the first session is a baseline, not a PR", () => {
    expect(detectPrs([session(kg(100))], "weighted")).toEqual([]);
  });

  test("equalling the previous best is not a PR", () => {
    expect(detectPrs([session(kg(100)), session(kg(100))], "weighted")).toEqual(
      [],
    );
  });

  test("one event per type per session, for the earliest best set", () => {
    const first105 = kg(105);
    const events = detectPrs(
      [session(kg(100)), session(kg(102), first105, kg(105))],
      "weighted",
    );
    const weight = ofType(events, "max_weight");
    expect(weight).toHaveLength(1);
    expect(weight[0]?.setId).toBe(first105.id);
  });

  test("a better e1RM at a lower weight is an e1RM PR only", () => {
    const events = detectPrs(
      [session(kg(110, 1)), session(kg(100, 5))],
      "weighted",
    );
    expect(ofType(events, "max_weight")).toEqual([]);
    const e = ofType(events, "max_e1rm");
    expect(e).toHaveLength(1);
    expect(e[0]?.value).toBeCloseTo(116.667, 3);
    expect(e[0]?.previous).toBe(110);
  });

  test("e1RM ignores sets over 12 reps", () => {
    const events = detectPrs(
      [session(kg(100, 5)), session(kg(90, 20))],
      "weighted",
    );
    expect(ofType(events, "max_e1rm")).toEqual([]);
  });

  test("mixed units: 220.462 lb is not heavier than 100 kg", () => {
    const events = detectPrs(
      [
        session(kg(100)),
        session(mkSet({ weight_value: 220.462, weight_unit: "lb" })),
      ],
      "weighted",
    );
    expect(ofType(events, "max_weight")).toEqual([]);
  });

  test("float noise above the previous best is not a PR", () => {
    // e.g. the same load reached via a lb→kg conversion or summed micro-plates
    const events = detectPrs(
      [session(kg(100)), session(kg(100 + 5e-10))],
      "weighted",
    );
    expect(ofType(events, "max_weight")).toEqual([]);
  });

  test("an invalid startedAt throws instead of ordering arbitrarily", () => {
    const bad = { ...session(kg(100)), startedAt: "not a date" };
    expect(() => detectPrs([session(kg(90)), bad], "weighted")).toThrow(
      RangeError,
    );
  });

  test("mixed units: 225 lb beats 100 kg, reported in kg", () => {
    const events = detectPrs(
      [
        session(kg(100)),
        session(mkSet({ weight_value: 225, weight_unit: "lb" })),
      ],
      "weighted",
    );
    const w = ofType(events, "max_weight");
    expect(w).toHaveLength(1);
    expect(w[0]?.value).toBeCloseTo(toKg(225, "lb"), 9);
    expect(w[0]?.value).toBeCloseTo(102.06, 2);
  });

  test("warm-up sets are ignored", () => {
    const events = detectPrs(
      [
        session(kg(100)),
        session(mkSet({ set_type: "warmup", weight_value: 120 })),
      ],
      "weighted",
    );
    expect(events).toEqual([]);
  });

  test("uncompleted sets are ignored", () => {
    const events = detectPrs(
      [
        session(kg(100)),
        session(mkSet({ weight_value: 120, completed_at: null })),
      ],
      "weighted",
    );
    expect(events).toEqual([]);
  });

  test("a deleted best set no longer counts", () => {
    const s1 = session(
      mkSet({ weight_value: 100, deleted_at: "2026-02-01T00:00:00.000Z" }),
    );
    const s2 = session(kg(90));
    const s3 = session(kg(95));
    const events = detectPrs([s1, s2, s3], "weighted");
    expect(ofType(events, "max_weight")).toEqual([
      {
        type: "max_weight",
        workoutId: s3.workoutId,
        setId: s3.sets[0]?.id,
        value: 95,
        previous: 90,
      },
    ]);
  });

  test("a session with no qualifying sets does not set the baseline", () => {
    const events = detectPrs(
      [session(mkSet({ completed_at: null })), session(kg(100))],
      "weighted",
    );
    expect(events).toEqual([]);
  });

  test("input order does not matter", () => {
    const sessions = [session(kg(100)), session(kg(105)), session(kg(110))];
    const reversed = [...sessions].reverse();
    expect(detectPrs(reversed, "weighted")).toEqual(
      detectPrs(sessions, "weighted"),
    );
  });

  test("events are ordered by session, then type", () => {
    const events = detectPrs(
      [session(kg(100)), session(kg(105)), session(kg(110))],
      "weighted",
    );
    expect(events.map((e) => [e.workoutId, e.type])).toEqual([
      [events[0]?.workoutId, "max_weight"],
      [events[0]?.workoutId, "max_e1rm"],
      [events[2]?.workoutId, "max_weight"],
      [events[2]?.workoutId, "max_e1rm"],
    ]);
    expect(events[0]?.workoutId).not.toBe(events[2]?.workoutId);
  });
});

describe("detectPrs: bodyweight", () => {
  test("less assistance is a max_added_load PR", () => {
    const events = detectPrs(
      [session(kg(-20, 8)), session(kg(-10, 8))],
      "bodyweight",
    );
    const e = ofType(events, "max_added_load");
    expect(e).toHaveLength(1);
    expect(e[0]?.value).toBe(-10);
    expect(e[0]?.previous).toBe(-20);
  });

  test("more reps in a set is a max_reps PR", () => {
    const events = detectPrs(
      [session(kg(0, 8)), session(kg(0, 10))],
      "bodyweight",
    );
    expect(ofType(events, "max_added_load")).toEqual([]);
    const r = ofType(events, "max_reps");
    expect(r).toHaveLength(1);
    expect(r[0]?.value).toBe(10);
    expect(r[0]?.previous).toBe(8);
  });

  test("null weight counts as no added load", () => {
    const events = detectPrs(
      [session(mkSet({ weight_value: null, reps: 8 })), session(kg(5, 8))],
      "bodyweight",
    );
    expect(ofType(events, "max_added_load")[0]?.previous).toBe(0);
  });

  test("never emits weight or e1RM PRs", () => {
    const events = detectPrs(
      [session(kg(10, 5)), session(kg(20, 8))],
      "bodyweight",
    );
    expect(events.map((e) => e.type).sort()).toEqual([
      "max_added_load",
      "max_reps",
    ]);
  });
});

describe("exerciseKindOf", () => {
  test("bodyweight equipment is bodyweight", () => {
    expect(exerciseKindOf("bodyweight")).toBe("bodyweight");
  });

  test("other equipment is weighted", () => {
    expect(exerciseKindOf("barbell")).toBe("weighted");
  });
});

describe("prSetIds", () => {
  test("stars every set that beats the running record", () => {
    const a = kg(102.5);
    const b = kg(105);
    const ids = prSetIds(
      [session(kg(100)), session(a, b, kg(101))],
      "weighted",
    );
    expect(ids).toEqual(new Set([a.id, b.id]));
  });

  test("gives no stars in the first session", () => {
    expect(prSetIds([session(kg(60), kg(80))], "weighted").size).toBe(0);
  });

  test("ignores warm-ups and not-done sets", () => {
    const ids = prSetIds(
      [
        session(kg(100)),
        session(
          mkSet({ weight_value: 120, reps: 1, set_type: "warmup" }),
          mkSet({ weight_value: 110, completed_at: null }),
        ),
      ],
      "weighted",
    );
    expect(ids.size).toBe(0);
  });

  test("compares mixed units in kg", () => {
    const heavier = mkSet({ weight_value: 225, weight_unit: "lb" });
    const lighter = mkSet({ weight_value: 220, weight_unit: "lb" });
    const ids = prSetIds(
      [session(kg(100)), session(heavier), session(lighter)],
      "weighted",
    );
    expect(ids).toEqual(new Set([heavier.id]));
  });

  test("for bodyweight uses added load and reps", () => {
    const assisted = mkSet({ weight_value: -20, reps: 10 });
    const loaded = mkSet({ weight_value: 10, reps: 5 });
    const neither = mkSet({ weight_value: 5, reps: 6 });
    const ids = prSetIds(
      [
        session(mkSet({ weight_value: null, reps: 8 })),
        session(assisted, loaded, neither),
      ],
      "bodyweight",
    );
    expect(ids).toEqual(new Set([assisted.id, loaded.id]));
  });

  test("includes every set detectPrs reports", () => {
    const sessions = [
      session(kg(100, 5), kg(90, 10)),
      session(kg(102.5, 3), kg(95, 8)),
      session(kg(80, 12), kg(105, 1)),
      session(kg(100, 6), kg(107.5, 2)),
    ];
    const ids = prSetIds(sessions, "weighted");
    const events = detectPrs(sessions, "weighted");
    expect(events.length).toBeGreaterThan(0);
    for (const e of events) expect(ids.has(e.setId)).toBe(true);
  });
});

describe("detectPrs and prSetIds agree on float ties", () => {
  test("a set only float-noise better than an earlier one in the session isn't the record set", () => {
    // Epley: 27.5×1 = 27.5; 25×3 = 27.500000000000004.
    const first = kg(27.5, 1);
    const tie = kg(25, 3);
    const sessions = [session(kg(20, 5)), session(first, tie)];
    const e1rm = ofType(detectPrs(sessions, "weighted"), "max_e1rm");
    expect(e1rm.map((e) => e.setId)).toEqual([first.id]);
    expect(prSetIds(sessions, "weighted").has(tie.id)).toBe(false);
  });
});

describe("mergePrRecords", () => {
  test("joins events on the same set", () => {
    const ev = (type: PrType, setId: string): PrEvent => ({
      type,
      workoutId: "w",
      setId,
      value: 1,
      previous: 0,
    });
    const events = [
      ev("max_weight", "s1"),
      ev("max_e1rm", "s1"),
      ev("max_e1rm", "s2"),
    ];
    expect(
      mergePrRecords(events).map(({ setId, types }) => ({ setId, types })),
    ).toEqual([
      { setId: "s1", types: ["max_weight", "max_e1rm"] },
      { setId: "s2", types: ["max_e1rm"] },
    ]);
    expect(mergePrRecords(events)[0]?.events).toHaveLength(2);
  });
});

test("exact rep bests compare units, keep first ties and include high reps", () => {
  const first = session(
    kg(80, 15),
    kg(100),
    mkSet({ weight_value: 200, set_type: "warmup", reps: 5 }),
  );
  const later = session(
    kg(80, 15),
    mkSet({ weight_value: 225, weight_unit: "lb", reps: 5 }),
    mkSet({ completed_at: null, reps: 2 }),
    mkSet({ deleted_at: first.startedAt, reps: 3 }),
    mkSet({ weight_value: null, reps: 4 }),
  );
  expect(recordsByReps([later, first], "weighted")).toEqual([
    { reps: 5, value: toKg(225, "lb"), workoutId: later.workoutId },
    { reps: 15, value: 80, workoutId: first.workoutId },
  ]);
});
test("bodyweight beats assisted at the same reps", () => {
  const s = session(kg(-10), mkSet({ weight_value: null, reps: 5 }));
  expect(recordsByReps([s], "bodyweight")).toEqual([
    { reps: 5, value: 0, workoutId: s.workoutId },
  ]);
});
