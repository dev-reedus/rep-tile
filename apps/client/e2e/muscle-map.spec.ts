import { expect, test, type Page } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
import { BENCH, overflowsIn } from "./helpers.ts";

/** Clicks the Body sheet's map at a point in shape units of a view. */
async function tapMap(
  page: Page,
  view: "front" | "back",
  x: number,
  y: number,
) {
  const map = page.getByRole("dialog", { name: en.body.title }).locator("svg");
  const b = await map.boundingBox();
  if (b === null) throw new Error("no map");
  // The 210 × 212 drawing is fitted and centred; figures start 2 units down.
  const s = Math.min(b.width / 210, b.height / 212);
  const left = b.x + (b.width - 210 * s) / 2;
  const top = b.y + (b.height - 212 * s) / 2;
  await page.mouse.click(
    left + (x + (view === "back" ? 110 : 0)) * s,
    top + (y + 2) * s,
  );
}

const bodyButton = (page: Page) =>
  page.getByRole("button", { name: en.body.button, exact: true });

test("tapping the chest filters the exercises", async ({ page }) => {
  await page.goto("/exercises");
  await bodyButton(page).click();
  await tapMap(page, "front", 60, 50);
  await expect(page.getByText(/^Chest · \d+ exercises$/)).toBeVisible();
  await page.getByRole("button", { name: en.body.show }).click();
  await expect(page.getByRole("dialog", { name: en.body.title })).toBeHidden();
  await expect(
    page
      .getByRole("group", { name: en.picker.muscle })
      .getByRole("button", { name: en.muscles.chest }),
  ).toHaveAttribute("aria-pressed", "true");
  const list = page.getByRole("list", { name: en.exercises.title });
  await expect(list.getByText(BENCH, { exact: true })).toBeVisible();
  await expect(list.getByText("Deadlift", { exact: true })).toBeHidden();
});

test("the exercise page shows its muscles", async ({ page }) => {
  await page.goto("/exercises");
  await page
    .getByRole("link", { name: new RegExp(BENCH) })
    .first()
    .click();
  await expect(
    page.getByRole("img", { name: "Works chest; also front delts, triceps" }),
  ).toBeVisible();
});

test("the Body sheet fits 360 px at 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/exercises");
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await bodyButton(page).click();
  await tapMap(page, "front", 60, 50);
  const show = page.getByRole("button", { name: en.body.show });
  await expect(show).toBeInViewport();
  expect(await overflowsIn(page, '[role="dialog"]')).toBe(false);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});

test("idle muscles show in the light theme", async ({ page }) => {
  await page.goto("/settings");
  const light = page.getByRole("radio", { name: en.settings.themes.light });
  await light.click();
  await expect(light).toBeChecked();
  await page.goto("/exercises");
  await page
    .getByRole("link", { name: new RegExp(BENCH) })
    .first()
    .click();
  const fills = await page.evaluate(() => {
    const idle = document.querySelector('[data-muscle="quads"]');
    if (idle === null) return null;
    return {
      idle: getComputedStyle(idle).fill,
      bg: getComputedStyle(document.body).backgroundColor,
    };
  });
  expect(fills).not.toBeNull();
  expect(fills?.idle).toBe("rgb(201, 208, 204)");
  expect(fills?.idle).not.toBe(fills?.bg);
});
