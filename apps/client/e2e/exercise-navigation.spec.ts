import { test, expect } from "@playwright/test";
import { openDiary, surface } from "./helpers.ts";
import en from "../src/i18n/en.json" with { type: "json" };

for (const picker of [false, true]) {
  test(`letter jumps, pinned search and back to top in the ${picker ? "picker" : "exercise library"}`, async ({
    page,
  }) => {
    await openDiary(page, picker ? "/workout" : "/exercises");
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
    const target = list.locator("li:has(:focus) strong");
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
    await scroller.evaluate((el) => {
      el.scrollTop -= 180;
    });
    await expect(top).toBeInViewport({ ratio: 1 });
    await top.click();
    await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBe(0);
    await expect(top).toBeHidden();
    await search.fill("deadlift");
    await expect(button(en.exercises.jump)).toHaveCount(0);
    await expect(list.locator("strong").first()).toHaveText("Deadlift");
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
