import { expect, test, type Page } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
import {
  choose,
  openDiary,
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
  await openDiary(page, "/workout");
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
  await expect(setsOf(page, "Pull Ups")).toHaveCount(3);
  await logFirstSet(page, "Barbell Bent Over Row", "60", "8");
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

  await openDiary(page, "/workout");
  await routines(page).getByRole("link", { name: /^Pull/ }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Pull" }),
  ).toBeVisible();
  const pullUp = page.getByRole("article", { name: "Pull Ups" });
  await pullUp.getByRole("button", { name: en.routines.editor.setsUp }).click();
  await expect(
    pullUp.getByRole("group", { name: en.routines.editor.sets }),
  ).toContainText("4");
  await page.getByRole("button", { name: "Start Pull" }).click();
  await expect(setsOf(page, "Pull Ups")).toHaveCount(4);
  await logFirstSet(page, "Barbell Bent Over Row", "66", "8");
  await surface(page).getByRole("button", { name: en.workout.finish }).click();
  await page
    .getByRole("dialog", { name: en.workout.finishConfirm.title })
    .getByRole("button", { name: en.workout.finishConfirm.confirm })
    .click();
  const comparison = summary(page).getByRole("region", {
    name: en.history.compare.title,
  });
  await expect(comparison).toContainText("+10%");
  await expect(comparison).toContainText("528 kg");
  await page.setViewportSize({ width: 360, height: 780 });
  await fitsAt200(page);
});

test("copy a past workout through the calendar", async ({ page }) => {
  await startWith(page, [BENCH]);
  await logFirstSet(page, BENCH, "60", "8");
  await surface(page).getByRole("button", { name: en.workout.finish }).click();
  await expect(summary(page)).toContainText("1 set · 480 kg");

  await openDiary(page, "/workout");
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

  await openDiary(page, "/workout/copy");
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
  await openDiary(page, "/workout/copy");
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
  const dock = page.locator('nav[data-placement="bottom"]');
  const bottom = (await dock.isVisible())
    ? (await dock.evaluate((el) => el.getBoundingClientRect().top)) - 8
    : main.y + main.height;
  // The message keeps its own 8 px bottom margin.
  expect(Math.abs(bottom - (box.y + box.height))).toBeLessThan(12);
});

test("build, reorder and reuse a custom plan, then start a single routine", async ({
  page,
}) => {
  await addPushPullLegs(page);
  const region = routines(page);
  await region.getByRole("button", { name: en.plans.new }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel(en.plans.name).fill("Week A");
  const save = sheet.getByRole("button", { name: en.common.save });
  await expect(save).toBeDisabled();
  const add = sheet.getByLabel(en.plans.addExisting);
  await choose(add, "Pull");
  await choose(add, "Push");
  await sheet.getByRole("button", { name: "Move routine 2 up" }).click();
  await sheet.getByRole("button", { name: /New routine/ }).click();
  await sheet.getByLabel("Routine 3 name").fill("Mobility");
  await save.click();
  const selected = region.getByRole("button", { name: "Week A" });
  await expect(selected).toHaveAttribute("aria-pressed", "true");
  await expect(region.getByRole("link")).toHaveText([
    /^Push/,
    /^Pull/,
    /^Mobility/,
  ]);
  await page.reload();
  await expect(selected).toHaveAttribute("aria-pressed", "true");
  await region.getByRole("link", { name: /Mobility/ }).click();
  await page
    .getByRole("main")
    .getByRole("link", { name: en.nav.workout })
    .click();
  await expect(selected).toHaveAttribute("aria-pressed", "true");
  await region.getByRole("button", { name: en.plans.edit }).click();
  await sheet.getByLabel(en.plans.name).fill("Week B");
  await sheet
    .getByRole("button", { name: "Remove routine 2 from plan" })
    .click();
  await save.click();
  await expect(region.getByRole("button", { name: "Week B" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(region.getByRole("link")).toHaveText([/^Push/, /^Mobility/]);
  await region.getByRole("button", { name: "Start Push" }).click();
  await expect(
    surface(page).getByRole("heading", { name: "Push", exact: true }),
  ).toBeVisible();
  await expect(card(page, BENCH)).toBeVisible();
});

test("deleting a plan keeps routines and a new plan fits large text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await openDiary(page, "/workout");
  await page.addStyleTag({ content: "html {font-size:200% !important}" });
  const region = routines(page);
  await region.getByRole("button", { name: en.plans.new }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel(en.plans.name).fill("Home");
  await sheet.getByRole("button", { name: /New routine/ }).click();
  await sheet.getByLabel("Routine 1 name").fill("Core");
  expect(await overflowsIn(page, '[role="dialog"]')).toBe(false);
  await sheet.getByRole("button", { name: en.common.save }).click();
  await region.getByRole("button", { name: en.plans.delete }).click();
  await sheet.getByRole("button", { name: en.plans.delete }).click();
  await expect(region.getByRole("button", { name: "Home" })).toHaveCount(0);
  await expect(region.getByRole("link", { name: /Core/ })).toBeVisible();
  expect(await overflowsIn(page, "main")).toBe(false);
});

test("starter plans stay available and each copy has its own routines", async ({
  page,
}) => {
  await addPushPullLegs(page);
  const region = routines(page);
  for (const name of ["PHUL · Upper / Lower", "PHUL · Upper / Lower (2)"]) {
    await region.getByRole("button", { name: en.plans.browse }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /^PHUL/ })
      .click();
    await expect(
      region.getByRole("button", { name, exact: true, pressed: true }),
    ).toBeVisible();
    await expect(region.getByRole("link")).toHaveCount(4);
  }
  await page.reload();
  await region
    .getByRole("button", {
      name: en.routines.starters.pushPullLegs,
      exact: true,
    })
    .click();
  await expect(region.getByRole("link")).toHaveCount(3);
  await region.getByRole("button", { name: en.plans.all }).click();
  await expect(region.getByRole("link")).toHaveCount(11);
});

test("set a progression range, reload and turn it off", async ({ page }) => {
  await addPushPullLegs(page);
  await routines(page).getByRole("link", { name: /^Pull/ }).click();
  const row = page.getByRole("article", { name: "Barbell Bent Over Row" });
  const open = row.getByRole("button", { name: en.progression.title });
  await open.click();
  const sheet = page.getByRole("dialog", { name: en.progression.title });
  const save = sheet.getByRole("button", { name: en.common.save });
  await sheet.getByLabel(en.progression.min).fill("6");
  await sheet.getByLabel(en.progression.max).fill("5");
  await expect(save).toBeDisabled();
  await sheet.getByLabel(en.progression.max).fill("8");
  await sheet.getByLabel(en.progression.step).fill("1,25");
  await save.click();
  const edit = row.getByRole("button", { name: /6–8 reps · \+1.25/ });
  await expect(edit).toBeVisible();
  await page.reload();
  await expect(edit).toBeVisible();
  await edit.click();
  await sheet.getByRole("button", { name: en.progression.off }).click();
  await expect(open).toBeVisible();
});

test("starter previews resize with the display", async ({ page }) => {
  await openDiary(page, "/workout");
  await page
    .getByRole("button", { name: en.routines.new, exact: true })
    .click();
  const sheet = page.getByRole("dialog", { name: en.routines.sheet.title });
  await sheet.getByText(en.routines.starters.preview).first().click();
  await expect(sheet.getByRole("img").first()).toBeVisible();
  for (const width of [1280, 700, 430, 320]) {
    await page.setViewportSize({ width, height: 540 });
    const bounds = await sheet.evaluate((el) => ({
      width: el.clientWidth,
      height: el.clientHeight,
      overflow: el.scrollWidth > el.clientWidth,
    }));
    expect(bounds.width).toBeGreaterThanOrEqual(
      Math.min(width, width >= 1024 ? 640 : 540),
    );
    expect(bounds.width).toBeLessThanOrEqual(width);
    expect(bounds.height).toBeLessThanOrEqual(540);
    expect(bounds.overflow).toBe(false);
  }
});
