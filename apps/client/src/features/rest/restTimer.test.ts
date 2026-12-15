import { describe, expect, it } from "vitest";
import {
  adjustRest,
  formatRest,
  isOver,
  pushRecent,
  remainingMs,
  restDurationFor,
  restartRest,
  startRest,
} from "./restTimer.ts";

const at = (iso: string) => new Date(iso);
const input = {
  workoutId: "w1",
  setId: "s1",
  exerciseName: "Bench press",
  durationSec: 120,
};
const T0 = at("2026-01-01T10:00:00.000Z");

describe("startRest", () => {
  it("ends durationSec after now and hasn't notified yet", () => {
    const s = startRest(input, T0);
    expect(s).toEqual({
      ...input,
      startedAt: "2026-01-01T10:00:00.000Z",
      endsAt: "2026-01-01T10:02:00.000Z",
      notified: false,
    });
    expect(remainingMs(s, T0)).toBe(120_000);
    expect(isOver(s, T0)).toBe(false);
  });
});

describe("adjustRest", () => {
  it("+15 and −15 move the end and the duration", () => {
    const s = startRest(input, T0);
    const plus = adjustRest(s, 15, T0);
    expect(plus.durationSec).toBe(135);
    expect(plus.endsAt).toBe("2026-01-01T10:02:15.000Z");
    const minus = adjustRest(s, -15, T0);
    expect(minus.durationSec).toBe(105);
    expect(minus.endsAt).toBe("2026-01-01T10:01:45.000Z");
  });

  it("never leaves less than nothing", () => {
    const s = startRest(input, T0);
    const late = at("2026-01-01T10:01:50.000Z"); // 10 s left
    const over = adjustRest(s, -15, late);
    expect(remainingMs(over, late)).toBe(0);
    expect(isOver(over, late)).toBe(true);
    expect(over.endsAt).toBe(late.toISOString());
  });

  it("clamps the duration to an hour", () => {
    const s = startRest({ ...input, durationSec: 3595 }, T0);
    expect(adjustRest(s, 15, T0).durationSec).toBe(3600);
    expect(adjustRest(s, 15, T0).endsAt).toBe("2026-01-01T11:00:00.000Z");
  });
});

describe("restartRest", () => {
  it("starts again from now, same set", () => {
    const s = startRest(input, T0);
    const later = at("2026-01-01T10:00:40.000Z");
    const r = restartRest(s, 180, later);
    expect(r.startedAt).toBe(later.toISOString());
    expect(r.endsAt).toBe("2026-01-01T10:03:40.000Z");
    expect(r.durationSec).toBe(180);
    expect(r.setId).toBe("s1");
  });
});

describe("restDurationFor", () => {
  it("follows the set type", () => {
    expect(restDurationFor("working", 150)).toBe(150);
    expect(restDurationFor("failure", 150)).toBe(150);
    expect(restDurationFor("warmup", 150)).toBe(60);
    expect(restDurationFor("warmup", 0)).toBe(60);
    expect(restDurationFor("drop", 150)).toBeNull();
    expect(restDurationFor("working", 0)).toBeNull();
  });
});

describe("pushRecent", () => {
  it("most recent first, distinct, at most 4, never 0", () => {
    expect(pushRecent([90, 120], 120)).toEqual([120, 90]);
    expect(pushRecent([1, 2, 3, 4], 5)).toEqual([5, 1, 2, 3]);
    expect(pushRecent([90], 0)).toEqual([90]);
  });
});

describe("formatRest", () => {
  it("m:ss", () => {
    expect(formatRest(90)).toBe("1:30");
    expect(formatRest(5)).toBe("0:05");
    expect(formatRest(600)).toBe("10:00");
  });
});
