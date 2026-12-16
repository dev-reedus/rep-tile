import type { Point } from "./progressData.ts";

export type Range = "3m" | "1y" | "all";

const DAY_MS = 86_400_000;
const RANGE_DAYS: Record<Exclude<Range, "all">, number> = {
  "3m": 91,
  "1y": 365,
};

/** Points that started within the range, ending at `now`. */
export function inRange(
  points: readonly Point[],
  range: Range,
  now: Date,
): Point[] {
  if (range === "all") return [...points];
  const from = now.getTime() - RANGE_DAYS[range] * DAY_MS;
  return points.filter((p) => Date.parse(p.startedAt) >= from);
}

/** 3 months, unless that shows fewer than 2 points while older ones exist. */
export function defaultRange(points: readonly Point[], now: Date): Range {
  const recent = inRange(points, "3m", now).length;
  return recent < 2 && points.length > recent ? "all" : "3m";
}
