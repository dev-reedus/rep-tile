import { describe, expect, test } from "vitest";
import {
  barIn,
  calculatePlates,
  loadableAround,
  plateSetIndex,
} from "./plates.ts";

const KG = [25, 20, 15, 10, 5, 2.5, 1.25].map((weight) => ({ weight }));
const LB = [45, 35, 25, 10, 5, 2.5].map((weight) => ({ weight }));

describe("calculatePlates", () => {
  test("exact load", () => {
    expect(calculatePlates({ target: 100, bar: 20, plates: KG })).toEqual({
      perSide: [25, 15],
      total: 100,
      exact: true,
    });
  });

  test("rounds to the closest achievable, above when closer", () => {
    expect(calculatePlates({ target: 61.5, bar: 20, plates: KG })).toEqual({
      perSide: [20, 1.25],
      total: 62.5,
      exact: false,
    });
  });

  test("a tie goes to the lighter load", () => {
    expect(calculatePlates({ target: 21.25, bar: 20, plates: KG })).toEqual({
      perSide: [],
      total: 20,
      exact: false,
    });
  });

  test("respects per-side plate counts", () => {
    const plates = [{ weight: 20, count: 1 }, { weight: 10 }];
    expect(calculatePlates({ target: 100, bar: 20, plates })).toEqual({
      perSide: [20, 10, 10],
      total: 100,
      exact: true,
    });
  });

  test("does not round up with a plate that is out of stock", () => {
    const plates = [{ weight: 20 }, { weight: 1.25, count: 0 }];
    expect(calculatePlates({ target: 61.5, bar: 20, plates })).toEqual({
      perSide: [20],
      total: 60,
      exact: false,
    });
  });

  test("lb plates", () => {
    expect(calculatePlates({ target: 135, bar: 45, plates: LB })).toEqual({
      perSide: [45],
      total: 135,
      exact: true,
    });
  });

  test("fractional plates give exact totals without float drift", () => {
    const r = calculatePlates({
      target: 23.5,
      bar: 20,
      plates: [{ weight: 1.25 }, { weight: 0.5 }],
    });
    expect(r.perSide).toEqual([1.25, 0.5]);
    expect(r.total).toBe(23.5);
    expect(r.exact).toBe(true);
  });

  test("unsorted plate list still loads heaviest first", () => {
    const plates = [{ weight: 5 }, { weight: 25 }, { weight: 10 }];
    expect(calculatePlates({ target: 100, bar: 20, plates }).perSide).toEqual([
      25, 10, 5,
    ]);
  });

  test("a target below the bar gives the bar alone", () => {
    expect(calculatePlates({ target: 10, bar: 20, plates: KG })).toEqual({
      perSide: [],
      total: 20,
      exact: false,
    });
  });

  test("a target equal to the bar is exact", () => {
    expect(calculatePlates({ target: 20, bar: 20, plates: KG })).toEqual({
      perSide: [],
      total: 20,
      exact: true,
    });
  });

  test("no plates available gives the bar alone", () => {
    expect(calculatePlates({ target: 60, bar: 20, plates: [] })).toEqual({
      perSide: [],
      total: 20,
      exact: false,
    });
  });

  test("limited counts: a lighter load is closer than adding a plate", () => {
    const plates = [
      { weight: 10, count: 1 },
      { weight: 2.5, count: 1 },
    ];
    expect(calculatePlates({ target: 38, bar: 20, plates })).toEqual({
      perSide: [10],
      total: 40,
      exact: false,
    });
  });

  test("limited counts: finds an exact load greedy misses", () => {
    const plates = [
      { weight: 25, count: 1 },
      { weight: 20, count: 2 },
    ];
    expect(calculatePlates({ target: 100, bar: 20, plates })).toEqual({
      perSide: [20, 20],
      total: 100,
      exact: true,
    });
  });

  test("non-canonical plates: finds an exact load greedy misses", () => {
    const plates = [{ weight: 15 }, { weight: 10 }];
    expect(calculatePlates({ target: 60, bar: 20, plates })).toEqual({
      perSide: [10, 10],
      total: 60,
      exact: true,
    });
  });

  test("fractional counts round down to whole plates", () => {
    const plates = [
      { weight: 20, count: 1.5 },
      { weight: 10, count: 0.5 },
    ];
    expect(calculatePlates({ target: 100, bar: 20, plates })).toEqual({
      perSide: [20],
      total: 60,
      exact: false,
    });
  });
});

describe("loadableAround", () => {
  test("neighbours of an unloadable weight", () => {
    expect(loadableAround({ target: 81, bar: 20, plates: KG })).toEqual({
      below: 80,
      above: 82.5,
    });
  });
  test("an exact weight has neighbours too", () => {
    expect(loadableAround({ target: 80, bar: 20, plates: KG })).toEqual({
      below: 77.5,
      above: 82.5,
    });
  });
  test("below the bar: only up, to the bar", () => {
    expect(loadableAround({ target: 15, bar: 20, plates: KG })).toEqual({
      below: null,
      above: 20,
    });
  });
  test("at the bar: nothing below", () => {
    expect(loadableAround({ target: 20, bar: 20, plates: KG })).toEqual({
      below: null,
      above: 22.5,
    });
  });
  test("lb plates stay clean", () => {
    expect(loadableAround({ target: 136, bar: 45, plates: LB })).toEqual({
      below: 135,
      above: 140,
    });
  });
  test("odd plates: gaps follow what is switched on", () => {
    const plates = [{ weight: 20 }, { weight: 10 }];
    expect(loadableAround({ target: 50, bar: 20, plates })).toEqual({
      below: 40,
      above: 60,
    });
  });
  test("plate counts limit the way up", () => {
    const plates = [{ weight: 10, count: 1 }];
    expect(loadableAround({ target: 50, bar: 20, plates })).toEqual({
      below: 40,
      above: null,
    });
  });
  test("no plates", () => {
    expect(loadableAround({ target: 50, bar: 20, plates: [] })).toEqual({
      below: 20,
      above: null,
    });
  });
});

describe("barIn", () => {
  test("default when none saved", () => {
    expect(barIn(null, "kg")).toBe(20);
    expect(barIn(null, "lb")).toBe(45);
  });
  test("standard bars pair across units", () => {
    expect(barIn({ value: 15, unit: "kg" }, "lb")).toBe(35);
    expect(barIn({ value: 45, unit: "lb" }, "kg")).toBe(20);
  });
  test("other bars convert to the nearest 0.5", () => {
    expect(barIn({ value: 12, unit: "kg" }, "lb")).toBe(26.5);
    expect(barIn({ value: 12, unit: "kg" }, "kg")).toBe(12);
  });
});

describe("plateSetIndex", () => {
  const s = (done: boolean) => ({
    completed_at: done ? "2026-01-01T00:00:00.000Z" : null,
  });
  test("first unticked", () => {
    expect(plateSetIndex([s(true), s(false), s(false)])).toBe(1);
  });
  test("all ticked: the last", () => {
    expect(plateSetIndex([s(true), s(true)])).toBe(1);
  });
  test("no sets", () => {
    expect(plateSetIndex([])).toBe(-1);
  });
});
