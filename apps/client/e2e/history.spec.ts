import { expect, test, type Page } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
import {
  openDiary,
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
  await expect(
    page.getByRole("heading", { name: en.nav.history, level: 1 }),
  ).toBeVisible();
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

const editLayer = (page: Page) =>
  page.getByRole("region", { name: en.history.edit.title });

async function editFirstWorkout(page: Page) {
  await page
    .getByRole("navigation", { name: en.nav.label })
    .getByRole("link", { name: en.nav.history })
    .click();
  await page
    .getByRole("list", { name: en.history.listLabel })
    .getByRole("link")
    .first()
    .click();
  await summary(page)
    .getByRole("button", { name: en.history.edit.edit })
    .click();
  await expect(editLayer(page)).toBeVisible();
}

test("the edit screen fits at 200% text size", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await finishOneSet(page);
  await editFirstWorkout(page);
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  expect(
    await overflowsIn(page, `section[aria-label="${en.history.edit.title}"]`),
  ).toBe(false);
  const start = await editLayer(page)
    .getByLabel(en.history.edit.start)
    .boundingBox();
  expect((start?.x ?? 0) + (start?.width ?? 0)).toBeLessThanOrEqual(360);
});

test("tabs and the live workout stay reachable while editing", async ({
  page,
}) => {
  await finishOneSet(page);
  // A new live workout, minimized.
  await openDiary(page, "/workout");
  await page.getByRole("button", { name: en.workout.start }).click();
  await surface(page)
    .getByRole("button", { name: en.workout.minimize })
    .click();
  await editFirstWorkout(page);
  // The page's enter fade briefly changes the stacking order. Check the
  // settled layout, not whatever a fast click happens to hit.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) =>
          !(a instanceof CSSAnimation) || a.animationName !== "content-enter",
      ),
  );
  await page
    .getByRole("button", { name: en.workout.open })
    .click({ trial: true });
  const exercises = page
    .getByRole("navigation", { name: en.nav.label })
    .getByRole("link", { name: en.nav.exercises });
  await exercises.click({ trial: true });
  // The last control scrolls clear of the dock, and the picker covers it.
  await editLayer(page)
    .getByRole("button", { name: en.log.addExercise })
    .click();
  const picker = page.getByRole("dialog", { name: en.picker.title });
  await expect(picker).toBeVisible();
  if ((page.viewportSize()?.width ?? 0) < 640) {
    const box = await exercises.boundingBox();
    expect(
      await picker.evaluate(
        (el, [x, y]) => el.contains(document.elementFromPoint(x, y)),
        [
          (box?.x ?? 0) + (box?.width ?? 0) / 2,
          (box?.y ?? 0) + (box?.height ?? 0) / 2,
        ] as const,
      ),
    ).toBe(true);
  }
  await picker.getByRole("button", { name: en.picker.close }).click();
  await exercises.click();
  await expect(editLayer(page)).toBeHidden();
  await expect(page).toHaveURL(/\/exercises/);
});

test("Back from a summary returns to the same place in History", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 420 });
  for (let i = 0; i < 4; i++) await finishOneSet(page);
  await page
    .getByRole("navigation", { name: en.nav.label })
    .getByRole("link", { name: en.nav.history })
    .click();
  const links = page
    .getByRole("list", { name: en.history.listLabel })
    .getByRole("link");
  await expect(links).toHaveCount(4);
  await links.last().scrollIntoViewIfNeeded();
  const before = await page.locator("main").evaluate((m) => m.scrollTop);
  expect(before).toBeGreaterThan(0);
  await links.last().click();
  await expect(summary(page)).toBeVisible();
  await page.goBack();
  await expect(links).toHaveCount(4);
  await expect
    .poll(() => page.locator("main").evaluate((m) => m.scrollTop))
    .toBe(before);
});

test("browse weekly and monthly sets by muscle at large text sizes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await finishOneSet(page);
  await page
    .getByRole("navigation", { name: en.nav.label })
    .getByRole("link", { name: en.nav.history })
    .click();
  const labels = en.history.muscleSets;
  await page.getByRole("button", { name: labels.title }).click();
  const sheet = page.getByRole("dialog", { name: labels.title });
  await expect(
    sheet.getByText(en.muscles.chest, { exact: true }),
  ).toBeVisible();
  await sheet.getByRole("button", { name: labels.previous }).click();
  await expect(sheet.getByText(labels.empty)).toBeVisible();
  await sheet.getByRole("button", { name: labels.current }).click();
  await sheet.getByRole("button", { name: labels.month }).click();
  await expect(
    sheet.getByText(en.muscles.chest, { exact: true }),
  ).toBeVisible();
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  expect(await overflowsIn(page, '[role="dialog"]')).toBe(false);
});
