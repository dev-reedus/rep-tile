import {
  CATALOG,
  CATALOG_BY_SLUG,
  isLoggable,
  loadInstructions,
} from "@reptile/exercise-data";
import { expect, test } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
import it from "../src/i18n/it.json" with { type: "json" };
import { openDiary, BENCH, card, startWith, surface } from "./helpers.ts";

const stepsEn = await loadInstructions("en");
const stepsIt = await loadInstructions("it");
const benchId = CATALOG_BY_SLUG.get("barbell-bench-press")?.id ?? "";
const benchStep = stepsEn[benchId]?.[0] ?? "";
// The visible exercise with the most Italian text.
const longestOf = (id: string) => (stepsIt[id] ?? []).join(" ").length;
const hipThrust = CATALOG.filter((e) => isLoggable(e.tracking)).reduce(
  (a, b) => (longestOf(b.id) > longestOf(a.id) ? b : a),
);
const longest = stepsIt[hipThrust.id] ?? [];

test("the picker's info button shows the cues and keeps the picker", async ({
  page,
}) => {
  await openDiary(page, "/workout");
  await page.getByRole("button", { name: en.workout.start }).click();
  await surface(page).getByRole("button", { name: en.log.addExercise }).click();
  const picker = page.getByRole("dialog", { name: en.picker.title });
  await picker.getByRole("searchbox").fill(BENCH);
  await picker.getByRole("button", { name: `How to do ${BENCH}` }).click();
  const sheet = page.getByRole("dialog", { name: BENCH });
  await expect(sheet.getByText(benchStep)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(picker).toBeVisible();
});

test("on a small phone the longest Italian how-to opens at the top and scrolls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openDiary(page, "/settings");
  await page.getByRole("radio", { name: "Italiano" }).click();
  await page.getByRole("link", { name: it.nav.workout }).click();
  await page.getByRole("button", { name: it.workout.start }).click();
  await page
    .getByRole("region", { name: it.workout.title })
    .getByRole("button", { name: it.log.addExercise })
    .click();
  const picker = page.getByRole("dialog", { name: it.picker.title });
  await picker.getByRole("searchbox").fill(hipThrust.names.it);
  await picker
    .getByRole("button", { name: `Come si esegue: ${hipThrust.names.it}` })
    .first()
    .click();
  const sheet = page.getByRole("dialog", { name: hipThrust.names.it });
  await expect(
    sheet.getByRole("heading", { name: hipThrust.names.it }),
  ).toBeInViewport();
  const last = sheet.getByText(longest.at(-1) ?? "");
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});

test("How to from the card menu", async ({ page }) => {
  await startWith(page, [BENCH]);
  await card(page, BENCH)
    .getByRole("button", { name: `Options for ${BENCH}` })
    .click();
  await page.getByRole("menuitem", { name: en.howTo.menu }).click();
  const sheet = page.getByRole("dialog", { name: BENCH });
  await expect(sheet.getByText(benchStep)).toBeVisible();
  await sheet.getByRole("button", { name: en.howTo.close }).click();
  await expect(sheet).toBeHidden();
  await expect(card(page, BENCH)).toBeVisible();
});
