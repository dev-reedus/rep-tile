/** count = plates available per side; omitted = unlimited. */
export type PlateStock = { weight: number; count?: number };

/** perSide is sorted heaviest first. */
export type PlateResult = { perSide: number[]; total: number; exact: boolean };

// Integer milli-units keep 1.25 / 0.5 / 2.5 lb plates free of float drift.
const toMilli = (x: number): number => Math.round(x * 1000);
const fromMilli = (m: number): number => m / 1000;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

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

  const stock = input.plates
    .map((p) => ({ weight: toMilli(p.weight), count: p.count ?? Infinity }))
    .filter((p) => p.weight > 0 && p.count > 0)
    .sort((a, b) => b.weight - a.weight);
  if (stock.length === 0)
    return { perSide: [], total: input.bar, exact: false };

  // Work in units of the plates' common divisor to keep the table small.
  const unit = stock.reduce((g, p) => gcd(g, p.weight), 0);
  const perSideTarget = (target - bar) / 2 / unit;
  const heaviest = (stock[0]?.weight ?? 0) / unit;
  // Nothing beyond one heaviest plate past the target can be closest.
  const limit = Math.ceil(perSideTarget) + heaviest;

  // reach[i][s]: per-side load s can be made from plates i.. (lighter ones).
  const weights = stock.map((p) => p.weight / unit);
  const copiesOf = stock.map((p, i) =>
    Math.min(p.count, Math.floor(limit / (weights[i] ?? 1))),
  );
  const reach: Uint8Array[] = Array.from(
    { length: stock.length + 1 },
    () => new Uint8Array(limit + 1),
  );
  (reach[stock.length] as Uint8Array)[0] = 1;
  for (let i = stock.length - 1; i >= 0; i--) {
    const w = weights[i] ?? 1;
    const next = reach[i + 1] as Uint8Array;
    const cur = reach[i] as Uint8Array;
    const copies = copiesOf[i] ?? 0;
    for (let s = 0; s <= limit; s++) {
      for (let k = 0; k <= copies && k * w <= s; k++) {
        if (next[s - k * w] === 1) {
          cur[s] = 1;
          break;
        }
      }
    }
  }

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
