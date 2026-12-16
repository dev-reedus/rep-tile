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

/**
 * A weight in another unit, rounded to that unit's step; none stays none.
 * A load never rounds away (0.5 lb → 0.5 kg, not 0), and zero is never -0.
 */
export function convertWeight(
  value: number | null,
  from: WeightUnit,
  to: WeightUnit,
): number | null {
  if (value === null) return null;
  if (value === 0) return 0;
  if (from === to) return value;
  const step = ROUND_STEP[to];
  const steps = Math.round(fromKg(toKg(value, from), to) / step);
  return (steps === 0 ? Math.sign(value) : steps) * step;
}
