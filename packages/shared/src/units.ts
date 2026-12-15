export type WeightUnit = "kg" | "lb";

/** Exact international avoirdupois pound. */
export const LB_TO_KG = 0.45359237;

export function toKg(value: number, unit: WeightUnit): number {
  return unit === "lb" ? value * LB_TO_KG : value;
}

export function fromKg(kg: number, unit: WeightUnit): number {
  return unit === "lb" ? kg / LB_TO_KG : kg;
}
