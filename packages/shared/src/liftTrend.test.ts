import { expect, it } from "vitest";
import { liftTrend } from "./liftTrend.ts";

const series = (...values: number[]) =>
  values.map((value, i) => ({
    value,
    localDate: new Date(Date.UTC(2026, 0, 1 + 7 * i))
      .toISOString()
      .slice(0, 10),
  }));

it("needs three estimates and keeps the last six", () => {
  expect(liftTrend(series(90, 100))).toBeNull();
  expect(liftTrend(series(200, 95, 97, 99, 101, 103, 105))).toMatchObject({
    status: "progressing",
    count: 6,
    percent: 2,
    slopeKg: 2,
    meanKg: 100,
  });
});
it("fits all points, not just the endpoints", () => {
  expect(liftTrend(series(100, 110, 90, 100))).toMatchObject({
    status: "declining",
    percent: -2,
  });
});
it.each([0.5, -0.5, 0])("includes %s percent in the stable band", (slope) => {
  expect(liftTrend(series(100 - slope, 100, 100 + slope))?.status).toBe(
    "stalling",
  );
});
it("only hints after four sessions spanning at least three weeks without improvement", () => {
  expect(liftTrend(series(100, 100, 100, 100))?.plateauDays).toBe(21);
  const close = series(100, 100, 100, 100);
  close[3] = { value: 100, localDate: "2026-01-21" };
  expect(liftTrend(close)?.plateauDays).toBeNull();
  expect(liftTrend(series(100, 100, 101, 100))?.plateauDays).toBeNull();
  expect(liftTrend(series(110, 105, 100, 95))?.plateauDays).toBeNull();
});
