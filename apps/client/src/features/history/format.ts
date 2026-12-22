import {
  fromKg,
  type ExerciseKind,
  type PrEvent,
  type WeightUnit,
} from "@reptile/shared";
import type { TFunction } from "i18next";
import { formatWeight } from "../workout/weight.ts";

/** "52 min", "1 h 05 min"; at least 1 min. */
export function formatDuration(ms: number, t: TFunction): string {
  const total = Math.max(1, Math.round(ms / 60_000));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h === 0
    ? t("history.duration.min", { m })
    : t("history.duration.hMin", { h, mm: String(m).padStart(2, "0") });
}

/** "6,420 kg": converted to `unit`, whole number, grouped. */
export function formatVolume(
  kg: number,
  unit: WeightUnit,
  locale: string,
): string {
  const n = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(
    Math.round(fromKg(kg, unit)),
  );
  return `${n} ${unit}`;
}

/** "52 min · 4 sets · 2,100 kg"; leaves out a zero duration and zero sets. */
export function workoutStats(
  totals: { durationMs: number; setsDone: number; volumeKg: number },
  unit: WeightUnit,
  locale: string,
  t: TFunction,
): string {
  const parts: string[] = [];
  // Imported workouts may have no times.
  if (totals.durationMs > 0) parts.push(formatDuration(totals.durationMs, t));
  if (totals.setsDone > 0)
    parts.push(
      t("history.summary.stats", {
        count: totals.setsDone,
        volume: formatVolume(totals.volumeKg, unit, locale),
      }),
    );
  return parts.join(" · ");
}

/** A PR's value: reps for max_reps, otherwise weight in `unit`. */
export function formatRecordValue(
  event: Pick<PrEvent, "type" | "value">,
  unit: WeightUnit,
  kind: ExerciseKind,
  locale: string,
): string {
  if (event.type === "max_reps") return String(event.value);
  const value = Math.round(fromKg(event.value, unit) * 100) / 100;
  // "BW" (no added load) has no unit.
  if (kind === "bodyweight" && value === 0)
    return formatWeight(0, kind, locale);
  return `${formatWeight(value, kind, locale)} ${unit}`;
}

function dayKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** "Today · 18:04", "Yesterday · 18:04", "Sat 12 Dec · 17:30" (+ year if not this year), in `timeZone`. */
export function historyDateLabel(
  startedAt: string,
  timeZone: string,
  now: Date,
  locale: string,
  t: TFunction,
): string {
  const start = new Date(startedAt);
  const time = new Intl.DateTimeFormat(locale, {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(start);
  const day = dayKey(start, timeZone);
  const today = dayKey(now, timeZone);
  // The calendar day before today (not now − 24 h, which DST changes break).
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const yesterday = new Date(Date.UTC(y, m - 1, d - 1))
    .toISOString()
    .slice(0, 10);
  let date: string;
  if (day === today) date = t("history.today");
  else if (day === yesterday) date = t("history.yesterday");
  else
    date = new Intl.DateTimeFormat(locale, {
      timeZone,
      weekday: "short",
      day: "numeric",
      month: "short",
      ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
    }).format(start);
  return `${date} · ${time}`;
}
