import { openDiary } from "./helpers.ts";
import { expect, test } from "@playwright/test";
import manifest from "../package.json" with { type: "json" };
import en from "../src/i18n/en.json" with { type: "json" };

test("About shows the packaged release version", async ({ page }) => {
  await openDiary(page, "/settings");
  await expect(
    page.getByText(`${en.app.name} v${manifest.version}`, { exact: true }),
  ).toBeVisible();
});

test("Image credits in Settings", async ({ page }) => {
  await openDiary(page, "/settings");
  await page.getByRole("button", { name: en.credits.open }).click();
  await expect(
    page.getByRole("dialog", { name: en.credits.open }).getByText(/^GV79/),
  ).toBeVisible();
});

test("licenses at 320 px wrap and scroll", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openDiary(page, "/settings");
  await page.getByRole("button", { name: en.about.licenses }).click();
  const sheet = page.getByRole("dialog", { name: en.about.licenses });
  await sheet.getByRole("button", { name: /^react 19\./ }).click();
  await expect(sheet.getByText("MIT License").first()).toBeVisible();
  expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});

test("a license far down the list opens at its top", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openDiary(page, "/settings");
  await page.getByRole("button", { name: en.about.licenses }).click();
  const sheet = page.getByRole("dialog", { name: en.about.licenses });
  // A long text far down: the detail is taller than the scroll offset.
  const last = sheet.getByRole("button", { name: /^victory-vendor / });
  await last.scrollIntoViewIfNeeded();
  await last.click();
  await expect(
    sheet.getByRole("button", { name: en.about.back }),
  ).toBeInViewport({ ratio: 1 });
});

test("About dialogs fit the viewport and give long text more space on desktop", async ({
  page,
}) => {
  await openDiary(page, "/settings");
  for (const name of [en.about.privacy, en.credits.open, en.about.licenses]) {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole("button", { name }).click();
    const dialog = page.getByRole("dialog", { name });
    await expect(dialog).toBeVisible();
    for (const width of [1280, 700, 320]) {
      await page.setViewportSize({ width, height: 600 });
      const bounds = await dialog.evaluate((el: HTMLElement) => ({
        width: el.offsetWidth,
        height: el.offsetHeight,
        overflow: el.scrollWidth > el.clientWidth,
      }));
      expect(bounds.width).toBeGreaterThanOrEqual(Math.min(width, 600));
      expect(bounds.width).toBeLessThanOrEqual(width);
      expect(bounds.height).toBeLessThanOrEqual(600);
      expect(bounds.overflow).toBe(false);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  }
});
