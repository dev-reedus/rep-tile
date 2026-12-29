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

test("floating tabs keep accessible names and touch targets at 200% text size", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await openDiary(page, "/settings");
  await page.addStyleTag({ content: "html {font-size:200% !important}" });
  const nav = page.getByRole("navigation", { name: en.nav.label });
  const main = page.getByRole("main");
  await expect(main).toHaveCSS("height", "680px");
  const dock = await nav.boundingBox();
  expect(dock?.x).toBeGreaterThan(0);
  expect((dock?.y ?? 0) + (dock?.height ?? 0)).toBeLessThan(680);
  for (const key of ["workout", "history", "exercises", "settings"] as const) {
    const link = nav.getByRole("link", { name: en.nav[key] });
    await expect(link).toBeInViewport({ ratio: 1 });
    const box = await link.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
    await expect(link.locator("svg")).toBeVisible();
    await expect(link.getByText(en.nav[key])).toHaveCSS("position", "absolute");
  }
  const last = page.getByRole("button", { name: en.about.privacy });
  await main.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  const row = await last.boundingBox();
  expect((row?.y ?? 0) + (row?.height ?? 0)).toBeLessThanOrEqual(dock?.y ?? 0);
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

test("mobile navigation follows the selected tab and the sheet handle dismisses only a long pull", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openDiary(page, "/workout");
  const indicator = page.getByRole("navigation").locator("ul");
  const position = () =>
    indicator.evaluate((el) => getComputedStyle(el, "::before").translate);
  await expect.poll(position).toBe("-50% -50%");
  await page.getByRole("link", { name: en.nav.settings }).click();
  await expect.poll(position).toContain("calc(");
  await expect(
    page.getByRole("link", { name: en.nav.settings }),
  ).toHaveAttribute("data-status", "active");
  const opener = page.getByRole("button", { name: en.about.privacy });
  await opener.click();
  const dialog = page.getByRole("dialog", { name: en.about.privacy });
  const handle = dialog.locator("[data-sheet-handle]");
  await expect(handle).toBeVisible();
  const pull = async (distance: number) => {
    const box = await handle.boundingBox();
    if (!box) throw Error("Missing sheet handle");
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + distance, { steps: 5 });
    await page.mouse.up();
  };
  await pull(20);
  await expect(dialog).toHaveCSS("translate", "none");
  await pull(88);
  await expect(dialog).toBeHidden();
});

test("phone swipes switch tabs without interrupting a workout", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "chromium-phone",
    "Uses Chromium touch input",
  );
  await startWorkout(page);
  const session = await page.context().newCDPSession(page);
  async function swipe(from: number, to: number) {
    for (let i = 0; i <= 6; i++) {
      await session.send("Input.dispatchTouchEvent", {
        type: i === 0 ? "touchStart" : "touchMove",
        touchPoints: [{ x: from + ((to - from) * i) / 6, y: 310 }],
      });
    }
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  }
  await swipe(300, 90);
  await expect(surface(page)).toBeVisible();
  await page.goBack();
  await expect(bar(page)).toBeVisible();
  await swipe(300, 90);
  await expect(page).toHaveURL(/\/history$/);
  await expect(bar(page)).toBeVisible();
  await swipe(90, 300);
  await expect(page).toHaveURL(/\/workout$/);
  await bar(page).click();
  await expect(surface(page)).toBeVisible();
});

test("the floating nav leaves a gap above a tall system bar", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Safe area emulation requires CDP");
  await page.setViewportSize({ width: 393, height: 852 });
  await openDiary(page, "/workout");
  const session = await page.context().newCDPSession(page);
  const nav = page.locator('nav[data-placement="bottom"]');
  for (const [bottom, offset] of [
    [48, 60],
    [24, 24],
    [0, 12],
  ] as const) {
    await session.send("Emulation.setSafeAreaInsetsOverride", {
      insets: { bottom },
    });
    await expect(nav).toHaveCSS("bottom", `${String(offset)}px`);
  }
});
