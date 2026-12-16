import { expect, test } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };

test("Image credits in Settings", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: en.credits.open }).click();
  await expect(
    page.getByRole("dialog", { name: en.credits.open }).getByText(/^GV79/),
  ).toBeVisible();
});

test("licenses at 320 px wrap and scroll", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/settings");
  await page.getByRole("button", { name: en.about.licenses }).click();
  const sheet = page.getByRole("dialog", { name: en.about.licenses });
  await sheet.getByRole("button", { name: /^react 19\./ }).click();
  await expect(sheet.getByText("MIT License").first()).toBeVisible();
  expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});
