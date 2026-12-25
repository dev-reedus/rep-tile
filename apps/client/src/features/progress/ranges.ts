import type { Point } from "./progressData.ts";

export const RANGES = ["1m", "3m", "6m", "1y", "all"] as const;
export type Range = (typeof RANGES)[number];

const RANGE_DAYS: Record<Exclude<Range, "all">, number> = {
  "1m": 30,
  "3m": 91,
  "6m": 182,
  "1y": 365,
};

/** YYYY-MM-DD of a local calendar day. */
function localDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${String(d.getFullYear())}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Points whose training day falls within the range, ending today. */
export function inRange(
  points: readonly Point[],
  range: Range,
  now: Date,
): Point[] {
  if (range === "all") return [...points];
  const from = localDay(
    new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - RANGE_DAYS[range],
    ),
  );
  return points.filter((p) => p.localDate >= from);
}

/** 3 months, unless that shows fewer than 2 points while older ones exist. */
export function defaultRange(points: readonly Point[], now: Date): Range {
  const recent = inRange(points, "3m", now).length;
  return recent < 2 && points.length > recent ? "all" : "3m";
}
