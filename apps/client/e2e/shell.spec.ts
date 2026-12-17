import { openDiary } from "./helpers.ts";
import { expect, test, type Page } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };

const surface = (page: Page) =>
  page.getByRole("region", { name: en.workout.title, exact: true });
const bar = (page: Page) => page.getByRole("button", { name: en.workout.open });

async function startWorkout(page: Page) {
  await openDiary(page, "/workout");
  await page.getByRole("button", { name: en.workout.start }).click();
  await expect(surface(page)).toBeVisible();
}

test("the workout overlay opens without fading through the resume page", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 393, height: 852 });
  await startWorkout(page);
  await expect(surface(page)).toHaveCSS("animation-name", "none");
  await expect(surface(page)).toHaveCSS("opacity", "1");
  await page.setViewportSize({ width: 820, height: 852 });
  await expect(page.locator('nav[data-placement="side"]')).toBeVisible();
  await expect(surface(page)).toHaveCSS("animation-name", "none");
});

test("a started workout survives a reload, its start time too", async ({
  page,
}) => {
  await startWorkout(page);
  const timer = surface(page).getByRole("timer");
  await expect(timer).toHaveText(/^0:0[2-9]$/);
  await page.reload();
  await expect(surface(page)).toBeVisible();
  // The clock keeps counting from the original start, not from 0:00.
  await expect(timer).toHaveText(/^\d+:\d\d$/);
  const [m = "0", sec = "0"] = (await timer.textContent())?.split(":") ?? [];
  expect(Number(m) * 60 + Number(sec)).toBeGreaterThanOrEqual(2);
});

test("a started workout survives a closed page", async ({ context, page }) => {
  await startWorkout(page);
  await page.close();
  const again = await context.newPage();
  await again.goto("/workout");
  await expect(
    again.getByRole("button", { name: en.workout.resume }),
  ).toBeVisible();
});

test("back closes the surface to the minimized bar", async ({ page }) => {
  await startWorkout(page);
  await page.goBack();
  await expect(surface(page)).toBeHidden();
  await expect(bar(page)).toBeVisible();
  await bar(page).click();
  await expect(surface(page)).toBeVisible();
});

test("finish clears the active workout", async ({ page }) => {
  await startWorkout(page);
  await page.getByRole("button", { name: en.workout.finish }).click();
  await expect(
    page.getByRole("region", { name: en.history.summary.title }),
  ).toBeVisible();
  await openDiary(page, "/workout");
  await expect(
    page.getByRole("button", { name: en.workout.start }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: en.workout.start }),
  ).toBeVisible();
});

test("discard asks first, then removes the workout (transaction on web)", async ({
  page,
}) => {
  await startWorkout(page);
  await page.getByRole("button", { name: en.workout.discard }).click();
  const dialog = page.getByRole("dialog", {
    name: en.workout.discardConfirm.title,
  });
  await dialog
    .getByRole("button", { name: en.workout.discardConfirm.confirm })
    .click();
  await expect(
    page.getByRole("button", { name: en.workout.start }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: en.workout.start }),
  ).toBeVisible();
});

test("without Web Locks a second tab waits and reads the saved workout", async ({
  context,
  page,
}) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, "locks", { value: undefined });
  });
  await startWorkout(page);
  const second = await context.newPage();
  await second.goto("/workout");
  await expect(second.getByText(en.boot.locked)).toBeVisible();
  await page.close();
  await second.getByRole("button", { name: en.workout.resume }).click();
  await expect(surface(second)).toBeVisible();
});

test("a second tab is locked out", async ({ context, page }) => {
  await openDiary(page, "/workout");
  await expect(
    page.getByRole("button", { name: en.workout.start }),
  ).toBeVisible();
  const second = await context.newPage();
  await second.goto("/workout");
  await expect(second.getByText(en.boot.locked)).toBeVisible();
  await page.getByRole("button", { name: en.workout.start }).click();
  await expect(surface(page)).toBeVisible();
});

test("a locked tab opens by itself when the other tab closes", async ({
  context,
  page,
}) => {
  await openDiary(page, "/workout");
  await expect(
    page.getByRole("button", { name: en.workout.start }),
  ).toBeVisible();
  const second = await context.newPage();
  await second.goto("/workout");
  await expect(second.getByText(en.boot.locked)).toBeVisible();
  await page.close();
  await expect(
    second.getByRole("button", { name: en.workout.start }),
  ).toBeVisible();
});

test("works offline after the first load", async ({
  context,
  page,
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "service worker offline check runs on Chromium",
  );
  await startWorkout(page);
  await page
    .waitForFunction(() => navigator.serviceWorker.controller !== null, null, {
      timeout: 15_000,
    })
    .catch(async () => {
      await page.reload();
      await page.waitForFunction(
        () => navigator.serviceWorker.controller !== null,
      );
    });
  await context.setOffline(true);
  await page.reload();
  await expect(surface(page)).toBeVisible();
  const mascot = surface(page).locator('img[src="/geckos/lift.png"]');
  await mascot.evaluate((image: HTMLImageElement) => image.decode());
});

test("desktop shows the workout next to the content", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "chromium-desktop", "desktop layout only");
  await startWorkout(page);
  await page.getByRole("link", { name: en.nav.history }).click();
  await expect(page.getByText(en.history.empty.title)).toBeVisible();
  await expect(surface(page)).toBeVisible();
});

test("tab labels stay inside their tabs at 200% text size", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await openDiary(page, "/workout");
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  const nav = page.getByRole("navigation", { name: en.nav.label });
  for (const key of ["workout", "history", "exercises", "settings"] as const) {
    const link = nav.getByRole("link", { name: en.nav[key] });
    const box = await link.boundingBox();
    const label = await link.locator("span").last().boundingBox();
    expect(label?.x ?? -1).toBeGreaterThanOrEqual((box?.x ?? 0) - 0.5);
    expect((label?.x ?? 0) + (label?.width ?? 0)).toBeLessThanOrEqual(
      (box?.x ?? 0) + (box?.width ?? 0) + 0.5,
    );
  }
});

test("settings headings sit inside their cards", async ({ page }) => {
  await openDiary(page, "/settings");
  const cards = page.locator(".settings-page > fieldset");
  await expect(cards).toHaveCount(8);
  for (const card of await cards.all()) {
    const inset = await card.evaluate((el) => {
      const title = el.querySelector("legend");
      return title
        ? title.getBoundingClientRect().top - el.getBoundingClientRect().top
        : -1;
    });
    expect(inset).toBeGreaterThanOrEqual(8);
  }
});

test("desktop shows starter plans beside the workout and adds a plan directly", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "chromium-desktop", "desktop layout only");
  await openDiary(page, "/workout");
  await page
    .locator("nav img")
    .evaluate((image: HTMLImageElement) => image.decode());
  const start = page.getByRole("button", { name: en.workout.start });
  const routines = page.getByRole("region", { name: en.routines.title });
  const plan = routines.getByRole("button", { name: "Add Full Body" });
  await expect(plan).toBeVisible();
  const left = await start.boundingBox();
  const right = await plan.boundingBox();
  expect(left && right && left.x + left.width < right.x).toBe(true);
  await plan.click();
  await expect(routines.getByRole("link")).toContainText(
    en.routines.starters.fullBody,
  );
});

test("navigation and dialogs respect the system motion preference", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openDiary(page, "/history");
  const workout = page
    .getByRole("navigation")
    .getByRole("link", { name: en.nav.workout });
  await workout.click();
  const content = page.locator("main .page-content > :first-child");
  await expect(content).toHaveCSS("animation-name", "content-enter");
  await page
    .getByRole("button", { name: en.routines.new, exact: true })
    .click();
  const sheet = page.getByRole("dialog", { name: en.routines.sheet.title });
  await expect(sheet).toHaveCSS("animation-name", "sheet-enter");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(sheet).toHaveCSS("animation-name", "none");
  await expect(content).toHaveCSS("animation-name", "none");
  await expect(workout.locator("svg")).toHaveCSS("translate", "none");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
});
