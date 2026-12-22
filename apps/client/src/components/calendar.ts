import type { BodyArea } from "@reptile/shared";

/** A calendar month; `month` is 1–12. */
export type YearMonth = { year: number; month: number };
/** A calendar day as YYYY-MM-DD (a workout's `local_date`). */
export type IsoDay = string;
/** What a trained day shows; `areas` is empty when no set counts. */
export type DayMark = { count: number; areas: readonly BodyArea[] };

const pad = (n: number) => String(n).padStart(2, "0");

/** Days are handled as UTC midnights so DST never shifts them. */
const toUtc = (day: IsoDay) => {
  const [y = 0, m = 1, d = 1] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUtc = (ms: number): IsoDay => {
  const date = new Date(ms);
  return `${String(date.getUTCFullYear())}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
};

export const isoDay = (ym: YearMonth, day: number): IsoDay =>
  `${String(ym.year)}-${pad(ym.month)}-${pad(day)}`;

export function monthOf(day: IsoDay): YearMonth {
  const [year = 0, month = 1] = day.split("-").map(Number);
  return { year, month };
}

export const dayOfMonth = (day: IsoDay): number => Number(day.slice(8, 10));

export function daysInMonth(ym: YearMonth): number {
  return new Date(Date.UTC(ym.year, ym.month, 0)).getUTCDate();
}

/** The month as [first day, first day of the next month). */
export const monthRange = (ym: YearMonth) => ({
  start: isoDay(ym, 1),
  end: isoDay(addMonths(ym, 1), 1),
});

export function addMonths(ym: YearMonth, n: number): YearMonth {
  const index = ym.year * 12 + (ym.month - 1) + n;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export const compareMonths = (a: YearMonth, b: YearMonth): number =>
  a.year * 12 + a.month - (b.year * 12 + b.month);

export const shiftDay = (day: IsoDay, days: number): IsoDay =>
  fromUtc(toUtc(day) + days * 86_400_000);

/** 0 = Sunday … 6 = Saturday. */
export const weekdayOf = (day: IsoDay): number =>
  new Date(toUtc(day)).getUTCDay();

/** Weeks of 7 cells (`null` outside the month), starting on `weekStart` (0 = Sunday). */
export function monthGrid(
  ym: YearMonth,
  weekStart: number,
): (IsoDay | null)[][] {
  const lead = (weekdayOf(isoDay(ym, 1)) - weekStart + 7) % 7;
  const cells: (IsoDay | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= daysInMonth(ym); d++) cells.push(isoDay(ym, d));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (IsoDay | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Week info is missing on older engines (Safari < 17.4, Firefox). */
type WeekInfoLocale = {
  getWeekInfo?: () => { firstDay: number };
  weekInfo?: { firstDay: number };
};

/** The language's first weekday (0 = Sunday); Monday for `it`, Sunday for `en` as a fallback. */
export function weekStartFor(lang: string): number {
  try {
    const locale = new Intl.Locale(lang) as unknown as WeekInfoLocale;
    const info = locale.getWeekInfo?.() ?? locale.weekInfo;
    if (info !== undefined) return info.firstDay % 7;
  } catch {
    // Unknown tag: use the fallback below.
  }
  return lang.startsWith("en") ? 0 : 1;
}

/** The device's local calendar day. */
export function todayIso(now: Date): IsoDay {
  return `${String(now.getFullYear())}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
