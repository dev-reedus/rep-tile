import { expect, test } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
test.use({ serviceWorkers: "block" });
test("first launch works offline, preserves a deep link and remembers completion", async ({
  page,
}) => {
  const auth: string[] = [];
  page.on("request", (req) => {
    if (new URL(req.url()).pathname.startsWith("/auth/")) auth.push(req.url());
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/history");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await expect(button(en.welcome.offline)).toBeVisible();
  expect(
    await page
      .locator('img[src="/geckos/welcome.png"]')
      .evaluate((el: HTMLImageElement) => el.naturalWidth),
  ).toBeGreaterThan(0);
  await button(en.about.privacy).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await button(en.auth.register).click();
  await expect(button(en.auth.send)).toBeVisible();
  await button(en.auth.close).click();
  await page.reload();
  await button(en.welcome.offline).click();
  const heading = page.getByRole("heading", {
    name: en.nav.history,
    exact: true,
  });
  await expect(heading).toBeVisible();
  await page.reload();
  await expect(heading).toBeVisible();
  await expect(button(en.welcome.offline)).toHaveCount(0);
  expect(auth).toEqual([]);
});

test("signing in completes welcome and keeps the diary accessible on reload", async ({
  page,
}) => {
  await page.route("**/auth/*", (route) =>
    route.fulfill({
      json: route.request().url().endsWith("/me")
        ? {
            id: "10000000-0000-4000-8000-000000000001",
            email: "member@example.test",
          }
        : { accessToken: "a".repeat(43), expiresIn: 600 },
    }),
  );
  await page.goto("/");
  const login = page.getByRole("button", { name: en.auth.login, exact: true });
  await login.click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel(en.auth.email, { exact: true })
    .fill("member@example.test");
  await dialog
    .getByLabel(en.auth.password, { exact: true })
    .fill("example passphrase");
  await dialog
    .getByRole("button", { name: en.auth.login, exact: true })
    .click();
  await expect(page.getByRole("navigation")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("navigation")).toBeVisible();
});

test("welcome keeps both choices in view on a short screen and wraps enlarged text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const offline = page.getByRole("button", { name: en.welcome.offline });
  await expect(offline).toBeInViewport({ ratio: 1 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await offline.click();
  await expect(page.getByRole("navigation")).toBeVisible();
});

test("welcome checks invitation rules only after signup is requested", async ({
  page,
}) => {
  let probes = 0;
  await page.route("**/server/info", (route) => {
    probes++;
    return route.fulfill({
      json: {
        service: "reptile",
        name: "Private server",
        version: "0.1.0",
        apiVersion: 1,
        features: {
          accounts: true,
          sync: true,
          registration: true,
          invitationRequired: true,
          accountDeletion: true,
        },
      },
    });
  });
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await expect(button(en.auth.register)).toBeVisible();
  expect(probes).toBe(0);
  await button(en.auth.register).click();
  await expect(page.getByLabel(en.auth.inviteCode)).toBeVisible();
  await button(en.auth.back).click();
  await expect(page.getByLabel(en.auth.inviteCode)).toHaveCount(0);
  await button(en.auth.forgot).click();
  await expect(page.getByLabel(en.auth.email)).toBeVisible();
  await expect(page.getByLabel(en.auth.inviteCode)).toHaveCount(0);
});
