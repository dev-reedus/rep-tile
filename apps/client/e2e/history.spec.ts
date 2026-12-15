import { expect, test, type Page } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
import {
  BENCH,
  logFirstSet,
  overflowsIn,
  startWith,
  surface,
} from "./helpers.ts";

const summary = (page: Page) =>
  page.getByRole("region", { name: en.history.summary.title });

async function finishOneSet(page: Page) {
  await startWith(page, [BENCH]);
  await logFirstSet(page, BENCH, "60", "8");
  await surface(page).getByRole("button", { name: en.workout.finish }).click();
  await expect(summary(page)).toContainText("1 set · 480 kg");
}

test("finish shows the summary and History keeps it across a reload", async ({
  page,
}) => {
  await finishOneSet(page);
  await expect(summary(page)).toContainText(BENCH);
  await page.reload();
  await expect(summary(page)).toContainText("1 set · 480 kg");
  await page
    .getByRole("navigation", { name: en.nav.label })
    .getByRole("link", { name: en.nav.history })
    .click();
  const list = page.getByRole("list", { name: en.history.listLabel });
  await expect(list.getByRole("link")).toHaveCount(1);
  await list.getByRole("link").click();
  await expect(summary(page)).toContainText("1 set · 480 kg");
});

test("delete a workout from its summary", async ({ page }) => {
  await finishOneSet(page);
  await summary(page).getByRole("button", { name: en.history.actions }).click();
  await page.getByRole("menuitem", { name: en.history.delete.action }).click();
  const dialog = page.getByRole("dialog", { name: en.history.delete.title });
  await dialog.getByRole("button", { name: en.history.delete.confirm }).click();
  await expect(page).toHaveURL(/\/history$/);
  await expect(page.getByText(en.history.empty.title)).toBeVisible();
  await page.reload();
  await expect(page.getByText(en.history.empty.title)).toBeVisible();
});

test("summary and history fit at 200% text size", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await finishOneSet(page);
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  expect(await overflowsIn(page, "main")).toBe(false);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  // Header buttons keep their 44 px and stay on screen.
  const more = await summary(page)
    .getByRole("button", { name: en.history.actions })
    .boundingBox();
  expect(more?.width ?? 0).toBeGreaterThanOrEqual(44);
  expect((more?.x ?? 0) + (more?.width ?? 0)).toBeLessThanOrEqual(360);
  await page
    .getByRole("navigation", { name: en.nav.label })
    .getByRole("link", { name: en.nav.history })
    .click();
  await expect(
    page.getByRole("list", { name: en.history.listLabel }),
  ).toBeVisible();
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  expect(await overflowsIn(page, "main")).toBe(false);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});
