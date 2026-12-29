import { test, expect } from "@playwright/test";
import { openDiary, surface } from "./helpers.ts";
import en from "../src/i18n/en.json" with { type: "json" };

for (const picker of [false, true]) {
  test(`letter jumps, pinned search and back to top in the ${picker ? "picker" : "exercise library"}`, async ({
    page,
  }) => {
    await openDiary(page, picker ? "/workout" : "/exercises");
    // Exercise unequal card heights even when the CI font fits every name.
    if (!picker) {
      await page.addStyleTag({
        content:
          '[aria-posinset$="2"] strong::after { content: "Extra line"; display: block; }',
      });
    }
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    if (picker) {
      await button(en.workout.start).click();
      await surface(page)
        .getByRole("button", { name: en.log.addExercise })
        .click();
    }
    const search = page.getByRole("searchbox", { name: en.picker.search });
    const list = page
      .getByRole("list")
      .filter({ has: page.locator("[data-index]") });
    const scroller = picker ? list.locator("..") : page.locator("main");
    await button(en.exercises.jump).click();
    await page
      .getByRole("dialog", { name: en.exercises.jump })
      .getByRole("button", { name: "S", exact: true })
      .click();
    const target = list
      .getByRole("listitem")
      .filter({ has: page.locator(":focus") })
      .locator("strong");
    await expect(target).toHaveText(/^S/);
    await expect(search).toBeInViewport({ ratio: 1 });
    await expect
      .poll(async () =>
        target.evaluate(
          (el) =>
            el.getBoundingClientRect().top -
            (document
              .querySelector("input[type=search]")
              ?.getBoundingClientRect().bottom ?? Infinity),
        ),
      )
      .toBeGreaterThanOrEqual(0);
    const top = button(en.exercises.top);
    await scroller.evaluate(
      (el) =>
        new Promise<void>((resolve) => {
          el.addEventListener(
            "scroll",
            () => {
              resolve();
            },
            { once: true },
          );
          el.scrollTop += 300;
        }),
    );
    await expect(top).toBeHidden();
    // Keep scrolling up, as a finger does. The list can miss the direction of
    // a single jump if its 150 ms idle timer fires before the scroll event.
    await expect(async () => {
      await scroller.evaluate((el) => {
        el.scrollTop -= 60;
      });
      await expect(top).toBeInViewport({ ratio: 1, timeout: 500 });
    }).toPass({ timeout: 5000 });
    // Above a letter jump, previously unseen rows replace estimated heights.
    // Track a visible row and the button across each scroll and resize pass.
    const trace = await scroller.evaluate(async (el, label) => {
      const frame = () => new Promise(requestAnimationFrame);
      const samples = [];
      for (let i = 0; i < 32; i++) {
        const row = Array.from(el.querySelectorAll("[data-index]")).find(
          (r) =>
            r.getBoundingClientRect().top >
            el.getBoundingClientRect().top + 140,
        );
        if (!row) throw new Error("Missing visible exercise");
        const before = row.getBoundingClientRect().top;
        el.scrollTop -= 52;
        await frame();
        await frame();
        await frame();
        samples.push({
          shift: row.getBoundingClientRect().top - before,
          shown: !!el.querySelector(`button[aria-label="${label}"]`),
        });
      }
      return samples;
    }, en.exercises.top);
    expect(trace.filter((s) => !s.shown || Math.abs(s.shift - 52) > 2)).toEqual(
      [],
    );
    await top.click();
    await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBe(0);
    await expect(top).toBeHidden();
    await search.fill("deadlift");
    await expect(button(en.exercises.jump)).toHaveCount(0);
    await expect(list.locator("strong").first()).toHaveText("Barbell Deadlift");
  });
}

test("the search and letter controls fit a narrow screen at 200% text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await openDiary(page, "/exercises");
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  const search = page.getByRole("searchbox", { name: en.picker.search });
  const jump = page.getByRole("button", { name: en.exercises.jump });
  await expect(jump).toBeInViewport({ ratio: 1 });
  expect(
    await search.evaluate((el) => {
      const row = el.parentElement;
      return (
        row !== null &&
        row.scrollWidth <= row.clientWidth &&
        el.getBoundingClientRect().width >= row.clientWidth - 1
      );
    }),
  ).toBe(true);
  await jump.click();
  const dialog = page.getByRole("dialog", { name: en.exercises.jump });
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("scrolling exercises stay below the status bar", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Safe area emulation requires CDP");
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setSafeAreaInsetsOverride", {
    insets: { top: 56 },
  });
  await openDiary(page, "/exercises");
  await expect(page.locator("[data-index]").first()).toBeVisible();
  const main = page.getByRole("main");
  await main.evaluate((el) => {
    el.scrollTop = 800;
  });
  await expect
    .poll(() => main.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(500);
  expect(await main.evaluate((el) => el.getBoundingClientRect().top)).toBe(56);
  const header = main
    .locator(".sticky")
    .filter({ has: page.getByRole("searchbox") });
  expect(await header.evaluate((el) => el.getBoundingClientRect().top)).toBe(
    56,
  );
});
