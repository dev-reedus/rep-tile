import { expect, test } from "@playwright/test";

test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 640 } });
test("public privacy and deletion pages work without the diary or JavaScript", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.resourceType()));
  await page.goto("/privacy");
  await expect(page.locator("h1")).toHaveText("RepTile privacy policy");
  await page.locator("main a[href='/delete-account']").click();
  await expect(page.locator("main a[href='/settings']")).toBeVisible();
  await expect(page.locator("main")).toContainText("Manage account");
  await expect(page.getByText("privacy@reedus.dev")).toHaveAttribute(
    "href",
    /^mailto:privacy@reedus\.dev\?subject=/,
  );
  await expect(page.getByText("support@reedus.dev")).toHaveAttribute(
    "href",
    "mailto:support@reedus.dev",
  );
  await page.getByText("Italiano", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "it");
  await expect(page.locator("main")).toContainText("Gestisci account");
  await page.locator("footer a").click();
  await expect(page).toHaveURL(/\/it\/privacy$/);
  await expect(page.locator("h1")).toContainText("Informativa sulla privacy");
  expect(
    requests.every((type) => type === "document" || type === "image"),
  ).toBe(true);
});
