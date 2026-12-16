import { expect, test, type Page } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
import {
  BENCH,
  card,
  firstSet,
  overflowsIn,
  startWith,
  surface,
} from "./helpers.ts";

/** Types a weight into the first set of bench, without ticking it. */
async function typeWeight(page: Page, weight: string) {
  const row = firstSet(page, BENCH);
  await row.getByRole("button", { name: /^Weight,/ }).click();
  await row.getByRole("textbox", { name: en.log.weight }).fill(weight);
  await row.getByRole("textbox", { name: en.log.weight }).press("Enter");
}

async function openPlates(page: Page) {
  await card(page, BENCH)
    .getByRole("button", { name: `Plates for ${BENCH}` })
    .click();
  const panel = page.getByRole("dialog", { name: en.plates.panel.title });
  await expect(panel).toBeVisible();
  return panel;
}

test("load the bar: up to a loadable weight, a lighter bar, fewer plates", async ({
  page,
}) => {
  await startWith(page, [BENCH]);
  await typeWeight(page, "81");
  let panel = await openPlates(page);
  await expect(panel).toContainText("81 kg can't be loaded exactly");
  await expect(
    panel.getByRole("button", { name: "Down to 80 kg" }),
  ).toBeVisible();
  await panel.getByRole("button", { name: "Up to 82.5 kg" }).click();
  await expect(panel).toContainText("Per side: 25 · 5 · 1.25");
  await expect(
    firstSet(page, BENCH).getByRole("button", { name: /^Weight, 82\.5 kg/ }),
  ).toBeVisible();

  await panel.getByText("15 kg", { exact: true }).click();
  await expect(panel).toContainText("Per side: 25 · 5 · 2.5 · 1.25");
  await page.keyboard.press("Escape");
  panel = await openPlates(page);
  await expect(panel.getByRole("radio", { name: "15 kg" })).toBeChecked();
  await page.keyboard.press("Escape");

  // Without 1.25 kg plates, 82.5 on a 15 kg bar no longer loads.
  await surface(page)
    .getByRole("button", { name: en.workout.minimize })
    .click();
  await page
    .getByRole("navigation", { name: en.nav.label })
    .getByRole("link", { name: en.nav.settings })
    .click();
  const plates = page.getByRole("group", { name: en.plates.settings.title });
  await plates.getByRole("switch", { name: "1.25 kg" }).click();
  await expect(plates.getByRole("switch", { name: "1.25 kg" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await page.getByRole("button", { name: en.workout.open }).click();
  panel = await openPlates(page);
  await expect(panel).toContainText("82.5 kg can't be loaded exactly");
});

test("the panel fits 360 px at 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await startWith(page, [BENCH]);
  await typeWeight(page, "142.5");
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  const panel = await openPlates(page);
  await expect(panel).toContainText("Per side:");
  expect(await overflowsIn(page, '[role="dialog"]')).toBe(false);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});
