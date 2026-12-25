import { expect, test } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
import {
  openDiary,
  BENCH,
  firstSet,
  logFirstSet,
  overflowsIn,
  startWith,
  surface,
} from "./helpers.ts";

const restBar = (page: import("@playwright/test").Page) =>
  surface(page).getByRole("region", { name: en.rest.title });
const restTimer = (page: import("@playwright/test").Page) =>
  restBar(page).getByRole("timer");

test("ticking a set starts the rest; +15 and Skip work", async ({ page }) => {
  await startWith(page, [BENCH]);
  await logFirstSet(page, BENCH, "60", "8");
  await expect(restTimer(page)).toHaveText(/^(3:00|2:5\d)$/);
  await restBar(page).getByRole("button", { name: en.rest.plus }).click();
  await expect(restTimer(page)).toHaveText(/^(3:1\d|3:0\d)$/);
  await expect(
    restBar(page).getByRole("button", { name: "Rest 3:00" }),
  ).toBeVisible();
  await restBar(page).getByRole("button", { name: en.rest.skip }).click();
  await expect(restBar(page)).toBeHidden();
});

test("the rest bar fits a small phone at 200% text size", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await startWith(page, [BENCH]);
  await logFirstSet(page, BENCH, "60", "8");
  await expect(restTimer(page)).toBeVisible();
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  // The time / name / Skip line never scrolls sideways (the chip row may, on purpose).
  expect(
    await overflowsIn(page, `section[aria-label="${en.rest.title}"] > div`),
  ).toBe(false);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await expect(
    restBar(page).getByRole("button", { name: en.rest.skip }),
  ).toBeInViewport({ ratio: 1 });
  await expect(
    surface(page).getByRole("button", { name: en.workout.finish }),
  ).toBeInViewport({ ratio: 1 });
});

test("Settings has the rest timer switches", async ({ page }) => {
  await openDiary(page, "/settings");
  const vibration = page.getByRole("switch", {
    name: en.settings.rest.vibration,
  });
  await expect(vibration).toHaveAttribute("aria-checked", "true");
  await vibration.click();
  await expect(vibration).toHaveAttribute("aria-checked", "false");
  await page.reload();
  await expect(
    page.getByRole("switch", { name: en.settings.rest.vibration }),
  ).toHaveAttribute("aria-checked", "false");
});

test("a superset advances to the partner, rests once and survives finishing", async ({
  page,
}) => {
  const partner = "Barbell curl";
  await startWith(page, [BENCH, partner]);
  await surface(page)
    .getByRole("button", { name: "Options for " + BENCH })
    .click();
  await page.getByRole("menuitem", { name: en.groups.create }).click();
  const dialog = page.getByRole("dialog", { name: en.groups.create });
  await dialog.getByRole("checkbox", { name: partner }).check();
  await dialog.getByRole("button", { name: en.common.save }).click();
  await expect(surface(page).getByText("Superset · A2")).toBeVisible();
  await logFirstSet(page, BENCH, "60", "8");
  await expect(firstSet(page, partner)).toBeFocused();
  await expect(restBar(page)).toBeHidden();
  await logFirstSet(page, partner, "20", "10");
  await expect(restBar(page)).toContainText(partner);
  await surface(page).getByRole("button", { name: en.workout.finish }).click();
  const summary = page.getByRole("region", { name: en.history.summary.title });
  await expect(summary.getByText("Superset · A1")).toBeVisible();
  await expect(summary.getByText("Superset · A2")).toBeVisible();
});
