/** count = plates available per side; omitted = unlimited. */
export type PlateStock = { weight: number; count?: number };

/** perSide is sorted heaviest first. */
export type PlateResult = { perSide: number[]; total: number; exact: boolean };

// Integer milli-units keep 1.25 / 0.5 / 2.5 lb plates free of float drift.
const toMilli = (x: number): number => Math.round(x * 1000);
const fromMilli = (m: number): number => m / 1000;

/**
 * Plates to load per side for a target total (all values in one unit).
 * Greedy, heaviest plate first. When the target can't be hit exactly, it
 * returns whichever is closer: the greedy load just below the target, or that
 * plus the lightest plate still in stock. A tie goes to the lighter load.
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
    .map((p) => ({ weight: toMilli(p.weight), left: p.count ?? Infinity }))
    .filter((p) => p.weight > 0 && p.left > 0)
    .sort((a, b) => b.weight - a.weight);

  const below: number[] = [];
  let remaining = Math.floor((target - bar) / 2);
  for (const plate of stock) {
    while (plate.left > 0 && plate.weight <= remaining) {
      below.push(plate.weight);
      remaining -= plate.weight;
      plate.left -= 1;
    }
  }

  const totalOf = (side: readonly number[]): number =>
    bar + 2 * side.reduce((sum, w) => sum + w, 0);

  let chosen = below;
  const inStock = stock.filter((p) => p.left > 0);
  const lightest = inStock[inStock.length - 1];
  if (lightest !== undefined && totalOf(below) !== target) {
    const above = [...below, lightest.weight].sort((a, b) => b - a);
    if (Math.abs(totalOf(above) - target) < Math.abs(target - totalOf(below)))
      chosen = above;
  }

  const total = totalOf(chosen);
  return {
    perSide: chosen.map(fromMilli),
    total: fromMilli(total),
    exact: total === target,
  };
}
