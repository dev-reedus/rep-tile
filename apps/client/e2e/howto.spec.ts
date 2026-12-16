import { HOW_TO, SEED_EXERCISES } from "@reptile/exercise-data";
import { expect, test } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
import it from "../src/i18n/it.json" with { type: "json" };
import { BENCH, card, startWith, surface } from "./helpers.ts";

const bench = HOW_TO["barbell-bench-press"];
if (bench === undefined) throw new Error("no bench how-to");
// The entry with the most Italian text (see the plan's Review Focus 5).
const longest = HOW_TO["hip-thrust"];
const hipThrust = SEED_EXERCISES.find((e) => e.slug === "hip-thrust");
if (longest === undefined || hipThrust === undefined)
  throw new Error("no hip thrust");

test("the picker's info button shows the cues and keeps the picker", async ({
  page,
}) => {
  await page.goto("/workout");
  await page.getByRole("button", { name: en.workout.start }).click();
  await surface(page).getByRole("button", { name: en.log.addExercise }).click();
  const picker = page.getByRole("dialog", { name: en.picker.title });
  await picker.getByRole("searchbox").fill(BENCH);
  await picker.getByRole("button", { name: `How to do ${BENCH}` }).click();
  const sheet = page.getByRole("dialog", { name: BENCH });
  await expect(sheet.getByText(bench.cues.en[0] ?? "")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(picker).toBeVisible();
});

test("on a small phone the longest Italian how-to opens at the top and scrolls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/settings");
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
    .click();
  const sheet = page.getByRole("dialog", { name: hipThrust.names.it });
  await expect(
    sheet.getByRole("heading", { name: hipThrust.names.it }),
  ).toBeInViewport();
  const last = sheet.getByText(longest.cues.it.at(-1) ?? "");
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
  await expect(sheet.getByText(bench.description.en)).toBeVisible();
  await sheet.getByRole("button", { name: en.howTo.close }).click();
  await expect(sheet).toBeHidden();
  await expect(card(page, BENCH)).toBeVisible();
});

test("Image credits in Settings", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: en.credits.open }).click();
  await expect(
    page.getByRole("dialog", { name: en.credits.open }).getByText(/^GV79/),
  ).toBeVisible();
});
