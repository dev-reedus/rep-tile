import { detectPrs, sessionVolumeKg, type StatsSet } from "@reptile/shared";
import { describe, expect, it } from "vitest";
import {
  currentRecords,
  metricsFor,
  points,
  recordHistory,
  type ProgressSession,
} from "./progressData.ts";

let n = 0;
const set = (
  weight: number | null,
  reps: number,
  extra: Partial<StatsSet> = {},
): StatsSet => ({
  id: `s${String(++n)}`,
  set_type: "working",
  weight_value: weight,
  weight_unit: "kg",
  reps,
  completed_at: "2026-01-01T10:00:00.000Z",
  deleted_at: null,
  ...extra,
});

const session = (day: string, sets: StatsSet[]): ProgressSession => ({
  workoutId: `w-${day}`,
  startedAt: `${day}T10:00:00.000Z`,
  localDate: day,
  inProgress: false,
  sets,
});

describe("points", () => {
  it("e1RM is the session's best estimate; warm-ups ignored", () => {
    const s = session("2026-01-05", [
      set(200, 5, { set_type: "warmup" }),
      set(100, 5),
      set(90, 10),
    ]);
    // Epley: 100 × (1 + 5/30) = 116.67; 90 × (1 + 10/30) = 120
    expect(points("e1rm", [s])[0]?.value).toBeCloseTo(120);
  });

  it("no e1RM above 12 reps, but top set and volume still count", () => {
    const s = session("2026-01-05", [set(40, 15)]);
    expect(points("e1rm", [s])).toEqual([]);
    expect(points("topSet", [s]).map((p) => p.value)).toEqual([40]);
    expect(points("volume", [s]).map((p) => p.value)).toEqual([600]);
  });

  it("top set is the heaviest non-warm-up weight in kg", () => {
    const s = session("2026-01-05", [
      set(140, 3, { set_type: "warmup" }),
      set(225, 5, { weight_unit: "lb" }),
      set(100, 5),
    ]);
    expect(points("topSet", [s])[0]?.value).toBeCloseTo(102.06, 1);
  });

  it("volume matches the shared session volume", () => {
    const sets = [
      set(100, 5),
      set(80, 8, { set_type: "drop" }),
      set(60, 8, { set_type: "warmup" }),
    ];
    expect(points("volume", [session("2026-01-05", sets)])[0]?.value).toBe(
      sessionVolumeKg(sets),
    );
  });

  it("bodyweight: reps and added load points, oldest first", () => {
    const a = session("2026-01-05", [set(null, 8), set(null, 10)]);
    const b = session("2026-01-01", [set(10, 6)]);
    expect(points("reps", [a, b]).map((p) => [p.localDate, p.value])).toEqual([
      ["2026-01-01", 6],
      ["2026-01-05", 10],
    ]);
    expect(points("addedLoad", [a, b]).map((p) => p.value)).toEqual([10, 0]);
  });
});

describe("metricsFor", () => {
  it("weighted: e1RM, top set, volume", () => {
    expect(metricsFor("weighted", [])).toEqual(["e1rm", "topSet", "volume"]);
  });
  it("bodyweight: added load only once used (extra weight or assistance)", () => {
    expect(
      metricsFor("bodyweight", [
        session("2026-01-01", [set(null, 8), set(0, 8)]),
      ]),
    ).toEqual(["reps"]);
    expect(
      metricsFor("bodyweight", [session("2026-01-01", [set(-20, 8)])]),
    ).toEqual(["reps", "addedLoad"]);
  });
});

describe("records", () => {
  const sessions = [
    session("2026-01-01", [set(100, 5)]),
    session("2026-01-08", [set(105, 5)]),
    session("2026-01-15", [set(102.5, 8)]),
  ];

  it("current records: latest value per type with what it beat", () => {
    const rows = currentRecords("weighted", sessions);
    const weight = rows.find((r) => r.type === "max_weight");
    expect(weight).toMatchObject({
      value: 105,
      previous: 100,
      workoutId: "w-2026-01-08",
      localDate: "2026-01-08",
    });
    const e1 = rows.find((r) => r.type === "max_e1rm");
    expect(e1?.workoutId).toBe("w-2026-01-15");
  });

  it("a baseline that was never beaten has no previous", () => {
    const rows = currentRecords("weighted", [
      session("2026-01-01", [set(100, 5)]),
    ]);
    expect(rows.map((r) => [r.type, r.value, r.previous])).toEqual([
      ["max_weight", 100, null],
      ["max_e1rm", expect.closeTo(116.67, 1), null],
    ]);
  });

  it("bodyweight without added load has no added-load record", () => {
    const rows = currentRecords("bodyweight", [
      session("2026-01-01", [set(null, 8)]),
    ]);
    expect(rows.map((r) => r.type)).toEqual(["max_reps"]);
  });

  it("record history is every detectPrs event, newest first", () => {
    const rows = recordHistory("weighted", sessions);
    const events = detectPrs(sessions, "weighted");
    expect(rows).toHaveLength(events.length);
    expect(rows.map((r) => r.localDate)).toEqual(
      [...rows.map((r) => r.localDate)].sort().reverse(),
    );
  });
});

describe("ties", () => {
  it("a tie within rounding keeps the first set, as History does", () => {
    const first = set(100, 3);
    const s = session("2026-01-05", [first, set(100 + 1e-12, 8)]);
    const weight = currentRecords("weighted", [s]).find(
      (r) => r.type === "max_weight",
    );
    expect(weight?.setId).toBe(first.id);
  });
});
