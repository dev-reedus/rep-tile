import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addMonths,
  compareMonths,
  dayOfMonth,
  monthGrid,
  monthOf,
  shiftDay,
  todayIso,
  weekStartFor,
} from "./calendar.ts";

const days = (ym: { year: number; month: number }) =>
  monthGrid(ym, 1)
    .flat()
    .filter((d) => d !== null);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("calendar math", () => {
  it("knows month lengths, leap years included", () => {
    expect(days({ year: 2028, month: 2 })).toHaveLength(29);
    expect(days({ year: 2027, month: 2 })).toHaveLength(28);
    expect(days({ year: 2100, month: 2 })).toHaveLength(28);
    expect(days({ year: 2000, month: 2 })).toHaveLength(29);
    expect(days({ year: 2026, month: 12 })).toHaveLength(31);
    expect(days({ year: 2026, month: 12 })[0]).toBe("2026-12-01");
  });

  it("pads the first week from the locale's week start", () => {
    // 1 December 2026 is a Tuesday.
    expect(monthGrid({ year: 2026, month: 12 }, 1)[0]).toEqual([
      null,
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ]);
    expect(monthGrid({ year: 2026, month: 12 }, 0)[0]?.slice(0, 3)).toEqual([
      null,
      null,
      "2026-12-01",
    ]);
    for (const week of monthGrid({ year: 2026, month: 12 }, 0))
      expect(week).toHaveLength(7);
  });

  it("week start per language", () => {
    expect(weekStartFor("it")).toBe(1);
    expect(weekStartFor("en")).toBe(0);
  });

  it("without week info (Firefox), Italian is Monday and English Sunday", () => {
    vi.stubGlobal("Intl", {
      ...Intl,
      Locale: class {
        constructor(public tag: string) {}
      },
    });
    expect(weekStartFor("it")).toBe(1);
    expect(weekStartFor("en")).toBe(0);
  });

  it("month and day arithmetic", () => {
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({
      year: 2027,
      month: 1,
    });
    expect(addMonths({ year: 2026, month: 1 }, -1)).toEqual({
      year: 2025,
      month: 12,
    });
    expect(addMonths({ year: 2026, month: 3 }, -26)).toEqual({
      year: 2024,
      month: 1,
    });
    expect(
      compareMonths({ year: 2026, month: 1 }, { year: 2025, month: 12 }),
    ).toBeGreaterThan(0);
    expect(shiftDay("2028-02-28", 1)).toBe("2028-02-29");
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDay("2026-03-01", -7)).toBe("2026-02-22");
    expect(monthOf("2026-12-08")).toEqual({ year: 2026, month: 12 });
    expect(dayOfMonth("2026-12-08")).toBe(8);
  });

  it("today is the local calendar day", () => {
    expect(todayIso(new Date(2026, 11, 15, 23, 30))).toBe("2026-12-15");
  });
});
