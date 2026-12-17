import { expect, test, type Page } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
import {
  openDiary,
  BENCH,
  card,
  logFirstSet,
  startWith,
  surface,
} from "./helpers.ts";

/** Visible, enabled controls whose cursor is not the pointer (or a drag hand). */
function withoutPointer(page: Page) {
  return page.evaluate(() => {
    const controls = document.querySelectorAll<HTMLElement>(
      [
        "button",
        "a[href]",
        "summary",
        "select",
        '[role="button"]',
        '[role="switch"]',
        '[role="radio"]',
        '[role="tab"]',
        '[role="option"]',
        '[role="menuitem"]',
        '[role="menuitemradio"]',
        'input[type="checkbox"]',
        'input[type="radio"]',
        "label:has(input[type='checkbox'], input[type='radio'])",
      ].join(","),
    );
    return [...controls]
      .filter(
        (el) =>
          el.getClientRects().length > 0 &&
          !el.matches(":disabled, [aria-disabled='true']") &&
          // Drag handles show the grab hand instead.
          !["pointer", "grab", "grabbing"].includes(
            getComputedStyle(el).cursor,
          ),
      )
      .map(
        (el) =>
          `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent).trim().slice(0, 40)}"`,
      );
  });
}

for (const path of ["/", "/history", "/exercises", "/settings"])
  test(`every control on ${path} shows the pointer cursor`, async ({
    page,
  }) => {
    await openDiary(page, path);
    await page.locator("main").waitFor();
    expect(await withoutPointer(page)).toEqual([]);
  });

test("controls in a sheet show the pointer cursor", async ({ page }) => {
  await openDiary(page, "/settings");
  await page.getByRole("button", { name: en.credits.open }).click();
  await page.getByRole("dialog").waitFor();
  expect(await withoutPointer(page)).toEqual([]);
});

test("controls in a live workout, its summary and the exercise page show the pointer cursor", async ({
  page,
}) => {
  await startWith(page, [BENCH]);
  await card(page, BENCH).waitFor();
  expect(await withoutPointer(page)).toEqual([]);
  await logFirstSet(page, BENCH, "60", "8");
  await surface(page).getByRole("button", { name: en.workout.finish }).click();
  await page.getByRole("region", { name: en.history.summary.title }).waitFor();
  expect(await withoutPointer(page)).toEqual([]);
  await openDiary(page, "/exercises");
  await page.getByRole("searchbox", { name: en.picker.search }).fill(BENCH);
  await page
    .getByRole("list", { name: en.exercises.title })
    .getByRole("link", { name: new RegExp(`^${BENCH}`) })
    .click();
  await page.getByRole("heading", { level: 1, name: BENCH }).waitFor();
  expect(await withoutPointer(page)).toEqual([]);
});

test("disabled buttons keep the default cursor", async ({ page }) => {
  await openDiary(page, "/settings");
  await page.locator("main").waitFor();
  const cursors = await page.evaluate(() =>
    [...document.querySelectorAll("button:disabled")].map(
      (el) => getComputedStyle(el).cursor,
    ),
  );
  expect(cursors.every((c) => c !== "pointer")).toBe(true);
});
