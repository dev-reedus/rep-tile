// @vitest-environment jsdom
import type { PrEvent } from "@reptile/shared";
import type { i18n } from "i18next";
import { beforeAll, describe, expect, it } from "vitest";
import { initI18n } from "../../i18n/i18n.ts";
import {
  formatDuration,
  formatRecordValue,
  formatVolume,
  historyDateLabel,
} from "./format.ts";

let i18: i18n;
beforeAll(async () => {
  i18 = await initI18n("en");
});

const event = (type: PrEvent["type"], value: number): PrEvent => ({
  type,
  workoutId: "w",
  setId: "s",
  value,
  previous: 0,
});

describe("format", () => {
  it("formats durations", () => {
    expect(formatDuration(52 * 60_000, i18.t)).toBe("52 min");
    expect(formatDuration(65 * 60_000, i18.t)).toBe("1 h 05 min");
    expect(formatDuration(30_000, i18.t)).toBe("1 min");
  });

  it("formats volume in lb with grouping", () => {
    expect(formatVolume(1000, "lb", "en")).toBe("2,205 lb");
    expect(formatVolume(10_000, "lb", "it")).toBe("22.046 lb");
    // Italian style leaves 4-digit numbers ungrouped.
    expect(formatVolume(1000, "lb", "it")).toBe("2205 lb");
    expect(formatVolume(512.5, "kg", "en")).toBe("513 kg");
  });

  it("record values in lb", () => {
    expect(
      formatRecordValue(
        event("max_weight", 102.0582833),
        "lb",
        "weighted",
        "en",
      ),
    ).toBe("225 lb");
    expect(
      formatRecordValue(event("max_e1rm", 102.5), "kg", "weighted", "it"),
    ).toBe("102,5 kg");
  });

  it("no added load reads BW, without a unit", () => {
    expect(
      formatRecordValue(event("max_added_load", 0), "kg", "bodyweight", "en"),
    ).toBe("BW");
  });

  it("bodyweight added load and reps", () => {
    expect(
      formatRecordValue(event("max_added_load", 10), "kg", "bodyweight", "en"),
    ).toBe("+10 kg");
    expect(
      formatRecordValue(event("max_reps", 12), "kg", "bodyweight", "en"),
    ).toBe("12");
  });

  describe("date labels", () => {
    const now = new Date("2026-03-10T20:00:00.000Z");
    const label = (iso: string, tz = "Europe/Rome") =>
      historyDateLabel(iso, tz, now, "en", i18.t);

    it("today and yesterday", () => {
      expect(label("2026-03-10T17:04:00.000Z")).toBe("Today · 18:04");
      expect(label("2026-03-09T16:30:00.000Z")).toBe("Yesterday · 17:30");
    });

    it("this year shows weekday and date, other years add the year", () => {
      const thisYear = label("2026-02-14T09:00:00.000Z");
      expect(thisYear).toMatch(/Sat.*14.*Feb|Feb.*14/);
      expect(thisYear).not.toMatch(/2026/);
      expect(thisYear).toMatch(/· 10:00$/);
      expect(label("2025-12-24T09:00:00.000Z")).toMatch(/2025/);
    });

    it("yesterday is the previous calendar day across a clock change", () => {
      // Mon 30 Mar 00:30 in Rome (summer time began Sun 29 Mar).
      const justAfter = new Date("2026-03-29T22:30:00.000Z");
      expect(
        historyDateLabel(
          "2026-03-29T08:00:00.000Z",
          "Europe/Rome",
          justAfter,
          "en",
          i18.t,
        ),
      ).toBe("Yesterday · 10:00");
    });

    it("uses the workout's timezone", () => {
      const noon = new Date("2026-03-10T12:00:00.000Z");
      const at = (tz: string) =>
        historyDateLabel("2026-03-09T16:00:00.000Z", tz, noon, "en", i18.t);
      // 17:00 on the 9th in Rome, already 01:00 on the 10th in Tokyo.
      expect(at("Europe/Rome")).toBe("Yesterday · 17:00");
      expect(at("Asia/Tokyo")).toBe("Today · 01:00");
    });
  });
});
