import { expect, test, type Page } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
import {
  BENCH,
  logFirstSet,
  overflowsIn,
  startWith,
  surface,
} from "./helpers.ts";

/** Two finished bench workouts: 60×8 on 10 Nov, 70×8 on 8 Dec. */
async function twoBenchWorkouts(page: Page) {
  for (const [day, kg] of [
    ["2026-11-10", "60"],
    ["2026-12-08", "70"],
  ] as const) {
    await page.clock.setFixedTime(new Date(`${day}T10:00:00`));
    await startWith(page, [BENCH]);
    await logFirstSet(page, BENCH, kg, "8");
    await surface(page)
      .getByRole("button", { name: en.workout.finish })
      .click();
    await expect(
      page.getByRole("region", { name: en.history.summary.title }),
    ).toBeVisible();
  }
}

async function openBench(page: Page) {
  await page
    .getByRole("navigation", { name: en.nav.label })
    .getByRole("link", { name: en.nav.exercises })
    .click();
  await page.getByRole("searchbox", { name: en.picker.search }).fill(BENCH);
  await page
    .getByRole("list", { name: en.exercises.title })
    .getByRole("link", { name: new RegExp(`^${BENCH}`) })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: BENCH }),
  ).toBeVisible();
}

test("log workouts, open the exercise, see the chart, records and history", async ({
  page,
}) => {
  await twoBenchWorkouts(page);
  await openBench(page);
  const best = page.getByRole("region", { name: en.progress.best });
  await expect(best).toContainText("70 kg × 8");
  const chart = page.getByRole("figure", { name: /^e1RM, last 3 months/ });
  await expect(chart).toBeVisible();
  const dots = page.getByTestId("progress-dot");
  await expect(dots).toHaveCount(2);
  await dots.last().click();
  await expect(page.getByText(/Dec 8 · 1 70×8/)).toBeVisible();
  const records = page.getByRole("list", { name: en.progress.records });
  await expect(records.getByRole("listitem")).toHaveCount(2);
  await expect(records).toContainText("(was 60 kg)");
  const history = page.getByRole("list", { name: en.progress.history });
  await expect(history.getByRole("link")).toHaveCount(2);
  await page
    .getByRole("radio", { name: en.progress.metric.volume })
    .check({ force: true });
  await expect(
    page.getByRole("figure", { name: /^Volume, last 3 months/ }),
  ).toBeVisible();
});

test("progress fits 360 px at 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await twoBenchWorkouts(page);
  await openBench(page);
  await expect(page.getByTestId("progress-dot")).toHaveCount(2);
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  expect(await overflowsIn(page, "main")).toBe(false);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});
