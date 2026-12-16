export type WeightUnit = "kg" | "lb";

/** Exact international avoirdupois pound. */
export const LB_TO_KG = 0.45359237;

export function toKg(value: number, unit: WeightUnit): number {
  return unit === "lb" ? value * LB_TO_KG : value;
}

export function fromKg(kg: number, unit: WeightUnit): number {
  return unit === "lb" ? kg / LB_TO_KG : kg;
}

/** Rounding when a weight changes unit: 0.5 kg, 1 lb. */
export const ROUND_STEP: Record<WeightUnit, number> = { kg: 0.5, lb: 1 };

/** A weight in another unit, rounded to that unit's step; none stays none. */
export function convertWeight(
  value: number | null,
  from: WeightUnit,
  to: WeightUnit,
): number | null {
  if (value === null || from === to) return value;
  const step = ROUND_STEP[to];
  return Math.round(fromKg(toKg(value, from), to) / step) * step;
}
