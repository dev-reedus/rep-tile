import { expect, test, type Page } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
import {
  BENCH,
  card,
  logFirstSet,
  overflowsIn,
  startWith,
  surface,
} from "./helpers.ts";

const summary = (page: Page) =>
  page.getByRole("region", { name: en.history.summary.title });

async function addNote(page: Page, text: string) {
  await card(page, BENCH)
    .getByRole("button", { name: `Options for ${BENCH}` })
    .click();
  await page.getByRole("menuitem", { name: en.log.addNote }).click();
  const box = card(page, BENCH).getByRole("textbox", {
    name: `Note for ${BENCH}`,
  });
  await expect(box).toBeFocused();
  await box.fill(text);
}

/** `area`: what must not scroll sideways (the rest bar's chip row may, by design). */
async function fitsAt200(page: Page, area: string) {
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  expect(await overflowsIn(page, area)).toBe(false);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
}

test("notes written in a workout show on its summary after a reload", async ({
  page,
}) => {
  await startWith(page, [BENCH]);
  await addNote(page, "seat 4");
  await surface(page)
    .getByRole("textbox", { name: en.workout.note })
    .fill("slept badly");
  await logFirstSet(page, BENCH, "60", "8");
  await surface(page).getByRole("button", { name: en.workout.finish }).click();
  await expect(summary(page)).toContainText("slept badly");
  await expect(
    summary(page).getByRole("region", { name: BENCH }),
  ).toContainText("seat 4");
  await page.reload();
  await expect(summary(page)).toContainText("slept badly");
  await expect(summary(page)).toContainText("seat 4");
});

test("long notes fit 360 px at 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const long = "x".repeat(120);
  await startWith(page, [BENCH]);
  await addNote(page, long);
  await surface(page)
    .getByRole("textbox", { name: en.workout.note })
    .fill(long);
  await logFirstSet(page, BENCH, "60", "8");
  await fitsAt200(page, 'section[aria-label="Workout"] > div.overflow-y-auto');
  await surface(page).getByRole("button", { name: en.workout.finish }).click();
  await expect(summary(page)).toContainText(long);
  await fitsAt200(page, "main");
});
