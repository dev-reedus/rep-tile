import type { ExerciseKind, WeightUnit } from "@reptile/shared";

export type Parsed = { ok: true; value: number | null } | { ok: false };

const WEIGHT_RE = /^([+-])?(\d+)(?:[.,](\d{1,2}))?$/;

/**
 * Typed weight: comma or dot decimals, at most 2. Empty clears it. Negative
 * (assisted) only for bodyweight exercises, where the value is added load.
 */
export function parseWeightInput(text: string, kind: ExerciseKind): Parsed {
  const t = text.trim().replace("−", "-");
  if (t === "") return { ok: true, value: null };
  const m = WEIGHT_RE.exec(t);
  if (m === null) return { ok: false };
  const value =
    Number(`${m[2] ?? ""}.${m[3] ?? "0"}`) * (m[1] === "-" ? -1 : 1);
  if (value < 0 && kind !== "bodyweight") return { ok: false };
  return { ok: true, value: value === 0 ? 0 : value };
}

/** Typed reps: an integer 0–999; empty clears them. */
export function parseRepsInput(text: string): Parsed {
  const t = text.trim();
  if (t === "") return { ok: true, value: null };
  if (!/^\d{1,3}$/.test(t)) return { ok: false };
  return { ok: true, value: Number(t) };
}

export function weightStep(unit: WeightUnit): number {
  return unit === "kg" ? 2.5 : 5;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** One +/− step. Weighted stops at 0; bodyweight crosses into assistance. */
export function stepWeight(
  value: number | null,
  unit: WeightUnit,
  dir: 1 | -1,
  kind: ExerciseKind,
): number {
  const next = round2((value ?? 0) + dir * weightStep(unit));
  return kind === "weighted" ? Math.max(0, next) : next;
}

/** "32,5" in Italian; bodyweight as "BW", "+10" or "−20". */
export function formatWeight(
  value: number | null,
  kind: ExerciseKind,
  locale: string,
): string {
  const fmt = (n: number) =>
    new Intl.NumberFormat(locale, {
      maximumFractionDigits: 2,
      useGrouping: false,
    }).format(n);
  if (kind === "bodyweight") {
    if (value === null || value === 0) return "BW";
    return value > 0 ? `+${fmt(value)}` : `−${fmt(-value)}`;
  }
  return value === null ? "" : fmt(value);
}
