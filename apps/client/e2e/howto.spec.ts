import { HOW_TO } from "@reptile/exercise-data";
import { expect, test } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
import { BENCH, card, startWith, surface } from "./helpers.ts";

const bench = HOW_TO["barbell-bench-press"];
if (bench === undefined) throw new Error("no bench how-to");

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
  const last = sheet.getByText(bench.cues.en.at(-1) ?? "");
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(picker).toBeVisible();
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
