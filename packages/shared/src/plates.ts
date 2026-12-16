import { fromKg, toKg } from "./units.ts";
import type { WeightUnit } from "./units.ts";
/** count = plates available per side; omitted = unlimited. */
export type PlateStock = { weight: number; count?: number };

/** perSide is sorted heaviest first. */
export type PlateResult = { perSide: number[]; total: number; exact: boolean };

// Integer milli-units keep 1.25 / 0.5 / 2.5 lb plates free of float drift.
const toMilli = (x: number): number => Math.round(x * 1000);
const fromMilli = (m: number): number => m / 1000;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

type Table = {
  /** Plates heaviest first, in milli-units. */
  stock: { weight: number; count: number }[];
  /** Common divisor of the plates, in milli-units. */
  unit: number;
  /** Plate weights and usable copies, in `unit`s. */
  weights: number[];
  copiesOf: number[];
  /** reach[i][s]: per-side load s can be made from plates i.. (lighter ones). */
  reach: Uint8Array[];
  limit: number;
};

/**
 * Which per-side loads the plates can make, up to one heaviest plate past
 * `perSide` (milli-units). Nothing further can be the nearest above: drop the
 * lightest plate of a nearer-above load and it would sit at or below.
 */
function reachTable(
  plates: readonly PlateStock[],
  perSide: number,
): Table | null {
  const stock = plates
    .map((p) => ({ weight: toMilli(p.weight), count: p.count ?? Infinity }))
    .filter((p) => p.weight > 0 && p.count > 0)
    .sort((a, b) => b.weight - a.weight);
  if (stock.length === 0) return null;

  // Work in units of the plates' common divisor to keep the table small.
  const unit = stock.reduce((g, p) => gcd(g, p.weight), 0);
  const heaviest = (stock[0]?.weight ?? 0) / unit;
  const limit = Math.ceil(Math.max(perSide, 0) / unit) + heaviest;

  const weights = stock.map((p) => p.weight / unit);
  const copiesOf = stock.map((p, i) =>
    // Whole plates only: a fractional count rounds down.
    Math.floor(Math.min(p.count, limit / (weights[i] ?? 1))),
  );
  const reach: Uint8Array[] = Array.from(
    { length: stock.length + 1 },
    () => new Uint8Array(limit + 1),
  );
  (reach[stock.length] as Uint8Array)[0] = 1;
  // Bounded copies in one pass per plate: `used[s]` is the fewest copies of
  // this plate that make s on top of lighter plates (time ∝ limit, so even a
  // tiny custom plate stays fast).
  const used = new Uint32Array(limit + 1);
  for (let i = stock.length - 1; i >= 0; i--) {
    const w = weights[i] ?? 1;
    const next = reach[i + 1] as Uint8Array;
    const cur = reach[i] as Uint8Array;
    const copies = copiesOf[i] ?? 0;
    for (let s = 0; s <= limit; s++) {
      if (next[s] === 1) {
        cur[s] = 1;
        used[s] = 0;
      } else if (s >= w && cur[s - w] === 1 && (used[s - w] ?? 0) < copies) {
        cur[s] = 1;
        used[s] = (used[s - w] ?? 0) + 1;
      }
    }
  }
  return { stock, unit, weights, copiesOf, reach, limit };
}

/**
 * Plates to load per side for a target total (all values in one unit).
 * Finds the achievable total closest to the target, respecting plate counts;
 * a tie goes to the lighter load. Search is exhaustive over reachable
 * per-side loads (a small subset-sum), with plates tried heaviest first so
 * the chosen combination favors heavy plates.
 */
export function calculatePlates(input: {
  target: number;
  bar: number;
  plates: readonly PlateStock[];
}): PlateResult {
  const target = toMilli(input.target);
  const bar = toMilli(input.bar);
  if (target <= bar) {
    return { perSide: [], total: input.bar, exact: target === bar };
  }
  const table = reachTable(input.plates, (target - bar) / 2);
  if (table === null) return { perSide: [], total: input.bar, exact: false };
  const { stock, unit, weights, copiesOf, reach, limit } = table;
  const perSideTarget = (target - bar) / 2 / unit;

  const reachable = reach[0] as Uint8Array;
  let best = 0;
  for (let s = 1; s <= limit; s++) {
    // Strictly closer only, so a tie keeps the lighter load.
    if (
      reachable[s] === 1 &&
      Math.abs(s - perSideTarget) < Math.abs(best - perSideTarget)
    ) {
      best = s;
    }
  }

  // Rebuild heaviest first: take as many of each plate as still leaves the
  // rest makeable from lighter plates.
  const perSide: number[] = [];
  let rest = best;
  for (let i = 0; i < stock.length; i++) {
    const w = weights[i] ?? 1;
    const next = reach[i + 1] as Uint8Array;
    let k = Math.min(copiesOf[i] ?? 0, Math.floor(rest / w));
    while (k > 0 && next[rest - k * w] !== 1) k--;
    for (let c = 0; c < k; c++) perSide.push(w * unit);
    rest -= k * w;
  }

  const total = bar + 2 * best * unit;
  return {
    perSide: perSide.map(fromMilli),
    total: fromMilli(total),
    exact: total === target,
  };
}

/**
 * The nearest loadable totals strictly below and strictly above `target`.
 * Below the bar the only way is up, to the bar itself.
 */
export function loadableAround(input: {
  target: number;
  bar: number;
  plates: readonly PlateStock[];
}): { below: number | null; above: number | null } {
  const target = toMilli(input.target);
  const bar = toMilli(input.bar);
  if (target < bar) return { below: null, above: input.bar };
  const table = reachTable(input.plates, (target - bar) / 2);
  if (table === null)
    return { below: target > bar ? input.bar : null, above: null };
  const { unit, reach, limit } = table;
  const reachable = reach[0] as Uint8Array;
  const perSide = (target - bar) / 2 / unit;
  let below: number | null = null;
  let above: number | null = null;
  for (let s = 0; s <= limit; s++) {
    if (reachable[s] !== 1) continue;
    if (s < perSide) below = s;
    else if (s > perSide) {
      above = s;
      break;
    }
  }
  const total = (s: number | null) =>
    s === null ? null : fromMilli(bar + 2 * s * unit);
  return { below: total(below), above: total(above) };
}

export type Bar = { value: number; unit: WeightUnit };

export const DEFAULT_PLATES: Record<WeightUnit, readonly number[]> = {
  kg: [25, 20, 15, 10, 5, 2.5, 1.25],
  lb: [45, 35, 25, 10, 5, 2.5],
};

export const DEFAULT_BAR: Record<WeightUnit, number> = { kg: 20, lb: 45 };

export const QUICK_BARS: Record<WeightUnit, readonly number[]> = {
  kg: [20, 15, 10],
  lb: [45, 35, 25],
};

/** The same bar in either unit: 20 kg ↔ 45 lb, 15 ↔ 35, 10 ↔ 25. */
const PAIRED: readonly { kg: number; lb: number }[] = [
  { kg: 20, lb: 45 },
  { kg: 15, lb: 35 },
  { kg: 10, lb: 25 },
];

/** A saved bar in `unit`: standard bars pair, others convert to the nearest 0.5. */
export function barIn(bar: Bar | null, unit: WeightUnit): number {
  if (bar === null) return DEFAULT_BAR[unit];
  if (bar.unit === unit) return bar.value;
  const pair = PAIRED.find((p) => p[bar.unit] === bar.value);
  if (pair !== undefined) return pair[unit];
  return Math.round(fromKg(toKg(bar.value, bar.unit), unit) * 2) / 2;
}

/** The set to load next: the first not ticked, else the last; −1 if none. */
export function plateSetIndex(
  sets: readonly { completed_at: string | null }[],
): number {
  const open = sets.findIndex((s) => s.completed_at === null);
  return open >= 0 ? open : sets.length - 1;
}

/** Rounding for a weight written back into the set's unit. */
export const ROUND_STEP: Record<WeightUnit, number> = { kg: 0.5, lb: 1 };

export type PlateLoad = {
  /** The set's weight in the plates unit. */
  target: number;
  /** Loaded (exactly, or within half a rounding step when the units differ). */
  loaded: { perSide: number[]; total: number } | null;
  /** Nearest loadable weights in the set's unit (rounded when the units differ). */
  up: number | null;
  down: number | null;
};

const convert = (x: number, from: WeightUnit, to: WeightUnit): number =>
  from === to ? x : fromKg(toKg(x, from), to);

/**
 * Plates for a set whose unit may differ from the plates'. The weight is
 * converted into the plates unit; with different units, a set within half a
 * rounding step of a loadable total counts as loaded, and ↑/↓ come back in
 * the set's unit rounded to 0.5 kg / 1 lb.
 */
export function plateLoad(input: {
  weight: number;
  weightUnit: WeightUnit;
  platesUnit: WeightUnit;
  /** In the plates unit. */
  bar: number;
  /** In the plates unit. */
  plates: readonly PlateStock[];
}): PlateLoad {
  const { weight, weightUnit, platesUnit, bar, plates } = input;
  const same = weightUnit === platesUnit;
  const step = ROUND_STEP[weightUnit];
  const target = convert(weight, weightUnit, platesUnit);
  const toSet = (total: number): number =>
    same
      ? total
      : fromMilli(
          toMilli(
            Math.round(convert(total, platesUnit, weightUnit) / step) * step,
          ),
        );

  const closest = calculatePlates({ target, bar, plates });
  const near = same
    ? closest.exact
    : Math.abs(convert(closest.total, platesUnit, weightUnit) - weight) <=
      step / 2 + 1e-9;
  // The paired empty bar (45 lb ↔ 20 kg …) is the bar itself.
  const pairedBar =
    !same &&
    toMilli(weight) ===
      toMilli(barIn({ value: bar, unit: platesUnit }, weightUnit));
  const loaded = pairedBar
    ? { perSide: [], total: bar }
    : near
      ? { perSide: closest.perSide, total: closest.total }
      : null;

  // Step outwards past any neighbour that rounds onto (or across) the weight.
  const next = (dir: "up" | "down"): number | null => {
    let from = target;
    for (;;) {
      const around = loadableAround({ target: from, bar, plates });
      const total = dir === "up" ? around.above : around.below;
      if (total === null) return null;
      const value = toSet(total);
      if (dir === "up" ? value > weight : value < weight) return value;
      from = total;
    }
  };
  return { target, loaded, up: next("up"), down: next("down") };
}
