import { describe, expect, it } from "vitest";
import {
  fromLocalInput,
  shiftStart,
  toLocalInput,
  validateWorkoutTimes,
} from "./times.ts";

const NOW = new Date("2026-03-10T12:00:00.000Z");
const check = (
  startedAt: string,
  endedAt: string,
  activeStartedAt: string | null = null,
) =>
  validateWorkoutTimes({ startedAt, endedAt }, { now: NOW, activeStartedAt });

describe("validateWorkoutTimes", () => {
  it("end before start", () => {
    expect(check("2026-03-09T10:00:00.000Z", "2026-03-09T10:00:00.000Z")).toBe(
      "endBeforeStart",
    );
  });
  it("future", () => {
    expect(check("2026-03-10T11:00:00.000Z", "2026-03-10T13:00:00.000Z")).toBe(
      "future",
    );
  });
  it("longer than 24 h", () => {
    expect(check("2026-03-08T10:00:00.000Z", "2026-03-09T10:00:01.000Z")).toBe(
      "tooLong",
    );
  });
  it("after the active workout's start", () => {
    expect(
      check(
        "2026-03-10T09:00:00.000Z",
        "2026-03-10T09:30:00.000Z",
        "2026-03-10T08:00:00.000Z",
      ),
    ).toBe("afterActive");
  });
  it("valid", () => {
    expect(
      check(
        "2026-03-09T10:00:00.000Z",
        "2026-03-09T11:00:00.000Z",
        "2026-03-10T08:00:00.000Z",
      ),
    ).toBeNull();
  });
});

describe("shiftStart", () => {
  it("keeps the duration", () => {
    expect(
      shiftStart(
        {
          started_at: "2026-03-09T10:00:00.000Z",
          ended_at: "2026-03-09T11:15:00.000Z",
        },
        "2026-03-08T09:00:00.000Z",
      ),
    ).toEqual({
      startedAt: "2026-03-08T09:00:00.000Z",
      endedAt: "2026-03-08T10:15:00.000Z",
    });
  });
});

describe("local inputs", () => {
  it("round-trip in the workout's timezone", () => {
    expect(toLocalInput("2026-01-10T17:04:00.000Z", "Europe/Rome")).toBe(
      "2026-01-10T18:04",
    );
    expect(fromLocalInput("2026-01-10T18:04", "Europe/Rome")).toBe(
      "2026-01-10T17:04:00.000Z",
    );
  });
  it("handle summer time", () => {
    expect(fromLocalInput("2026-07-01T18:04", "Europe/Rome")).toBe(
      "2026-07-01T16:04:00.000Z",
    );
    expect(toLocalInput("2026-07-01T16:04:00.000Z", "Europe/Rome")).toBe(
      "2026-07-01T18:04",
    );
  });
  it("an empty or malformed value is null", () => {
    expect(fromLocalInput("", "Europe/Rome")).toBeNull();
    expect(fromLocalInput("2026-13-45T99:99", "Europe/Rome")).toBeNull();
  });
});
