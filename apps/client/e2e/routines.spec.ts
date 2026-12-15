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

const routines = (page: Page) =>
  page.getByRole("region", { name: en.routines.title });
const summary = (page: Page) =>
  page.getByRole("region", { name: en.history.summary.title });
const setsOf = (page: Page, name: string) =>
  card(page, name).getByRole("group", { name: /^Set / });

async function addPushPullLegs(page: Page) {
  await page.goto("/workout");
  await page
    .getByRole("button", { name: en.routines.new, exact: true })
    .click();
  const sheet = page.getByRole("dialog", { name: en.routines.sheet.title });
  await sheet
    .getByRole("button", {
      name: new RegExp(`^${en.routines.starters.pushPullLegs}`),
    })
    .click();
  await expect(sheet).toBeHidden();
  await expect(routines(page).getByRole("link")).toHaveCount(3);
}

async function fitsAt200(page: Page) {
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  expect(await overflowsIn(page, "main")).toBe(false);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
}

test("start a starter routine, finish it, edit the routine, start again", async ({
  page,
}) => {
  await addPushPullLegs(page);
  await routines(page).getByRole("button", { name: "Start Pull" }).click();
  await expect(
    surface(page).getByRole("heading", { name: "Pull", exact: true }),
  ).toBeVisible();
  await expect(setsOf(page, "Pull-up")).toHaveCount(3);
  await logFirstSet(page, "Barbell row", "60", "8");
  await surface(page).getByRole("button", { name: en.workout.finish }).click();
  await page
    .getByRole("dialog", { name: en.workout.finishConfirm.title })
    .getByRole("button", { name: en.workout.finishConfirm.confirm })
    .click();
  await expect(
    summary(page).getByRole("heading", { level: 1, name: "Pull" }),
  ).toBeVisible();

  await page
    .getByRole("navigation", { name: en.nav.label })
    .getByRole("link", { name: en.nav.history })
    .click();
  const list = page.getByRole("list", { name: en.history.listLabel });
  await expect(list.getByRole("link").first()).toContainText("Pull");

  await page.goto("/workout");
  await routines(page).getByRole("link", { name: /^Pull/ }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Pull" }),
  ).toBeVisible();
  const pullUp = page.getByRole("article", { name: "Pull-up" });
  await pullUp.getByRole("button", { name: en.routines.editor.setsUp }).click();
  await expect(
    pullUp.getByRole("group", { name: en.routines.editor.sets }),
  ).toContainText("4");
  await page.getByRole("button", { name: "Start Pull" }).click();
  await expect(setsOf(page, "Pull-up")).toHaveCount(4);
});

test("copy a past workout through the calendar", async ({ page }) => {
  await startWith(page, [BENCH]);
  await logFirstSet(page, BENCH, "60", "8");
  await surface(page).getByRole("button", { name: en.workout.finish }).click();
  await expect(summary(page)).toContainText("1 set · 480 kg");

  await page.goto("/workout");
  await page.getByRole("link", { name: en.workout.copy.button }).click();
  const page_ = page.getByRole("region", { name: en.workout.copy.title });
  await expect(page_.getByRole("grid")).toBeVisible();
  await expect(
    page_.getByRole("gridcell", { selected: true }).getByRole("button"),
  ).toHaveAccessibleName(/1 workout/);
  await expect(page_.getByRole("listitem")).toContainText([BENCH]);
  await page_.getByRole("button", { name: en.workout.copy.start }).click();
  await expect(setsOf(page, BENCH)).toHaveCount(1);
});

test("routine editor and copy calendar fit 360 px at 200% text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await startWith(page, [BENCH]);
  await logFirstSet(page, BENCH, "60", "8");
  await surface(page).getByRole("button", { name: en.workout.finish }).click();
  await expect(summary(page)).toBeVisible();

  await addPushPullLegs(page);
  await routines(page).getByRole("link", { name: /^Push/ }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Push" }),
  ).toBeVisible();
  await fitsAt200(page);

  await page.goto("/workout/copy");
  await expect(page.getByRole("grid")).toBeVisible();
  await fitsAt200(page);
});

test("a horizontal swipe on the calendar changes the month", async ({
  page,
  browserName,
}, info) => {
  test.skip(
    browserName !== "chromium" || info.project.name !== "chromium-phone",
    "touch emulation via CDP",
  );
  for (const day of ["2026-11-10", "2026-12-08"]) {
    await page.clock.setFixedTime(new Date(`${day}T10:00:00`));
    await startWith(page, [BENCH]);
    await logFirstSet(page, BENCH, "60", "8");
    await surface(page)
      .getByRole("button", { name: en.workout.finish })
      .click();
    await expect(summary(page)).toBeVisible();
  }
  await page.goto("/workout/copy");
  const grid = page.getByRole("grid");
  await expect(grid).toHaveAccessibleName("December 2026");
  const box = await grid.boundingBox();
  if (box === null) throw new Error("no grid");
  const y = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y }],
    });
  await touch("touchStart", box.x + 40);
  for (let x = 60; x <= 260; x += 20) await touch("touchMove", box.x + x);
  await touch("touchEnd", box.x + 260);
  await expect(grid).toHaveAccessibleName("November 2026");
});

test("the page undo message sits at the bottom of the content area", async ({
  page,
}) => {
  // Taller than the page's content, so the message can't ride on it.
  const width = page.viewportSize()?.width ?? 400;
  await page.setViewportSize({ width, height: 2000 });
  await addPushPullLegs(page);
  const toast = page.getByRole("status", { name: en.log.undoRegionPage });
  await expect(toast).toContainText("3 routines added");
  const main = await page.locator("main").boundingBox();
  const box = await toast.boundingBox();
  if (main === null || box === null) throw new Error("no boxes");
  // The message keeps its own 8 px bottom margin.
  expect(Math.abs(main.y + main.height - (box.y + box.height))).toBeLessThan(
    12,
  );
});
