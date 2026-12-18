import { openDiary } from "./helpers.ts";
import { expect, test } from "@playwright/test";
import it from "../src/i18n/it.json" with { type: "json" };
import en from "../src/i18n/en.json" with { type: "json" };
// Keep the PWA worker from bypassing Playwright’s simulated auth routes.
test.use({ serviceWorkers: "block" });
test("account access is opt-in and restores a browser session after reload", async ({
  page,
}) => {
  const email = "athlete@example.test";
  const token = "a".repeat(43);
  const calls: string[] = [];
  let active = false;
  await page.route("**/auth/*", async (route) => {
    const action = new URL(route.request().url()).pathname;
    calls.push(action);
    if (action === "/auth/login") active = true;
    if (action === "/auth/logout") {
      active = false;
      return route.fulfill({ status: 204 });
    }
    if (!active) return route.fulfill({ status: 401 });
    if (action === "/auth/me") {
      expect(route.request().headers().authorization).toBe("Bearer " + token);
      return route.fulfill({
        json: { id: "11111111-1111-4111-8111-111111111111", email },
      });
    }
    return route.fulfill({ json: { accessToken: token, expiresIn: 600 } });
  });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await openDiary(page, "/settings");
  await expect(button(en.auth.open)).toBeVisible();
  expect(calls).toEqual([]);
  await button(en.auth.open).click();
  await page.getByLabel(en.auth.email, { exact: true }).fill(email);
  await page
    .getByLabel(en.auth.password, { exact: true })
    .fill("a test passphrase");
  await button(en.auth.login).click();
  await expect(page.getByText(email)).toBeVisible();
  await page.reload();
  await button(en.auth.open).click();
  await expect(page.getByText(email)).toBeVisible();
  expect(calls.slice(-2)).toEqual(["/auth/refresh", "/auth/me"]);
  await button(en.auth.logout).click();
  await expect(button(en.auth.login)).toBeVisible();
  await button(en.auth.close).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("Italian account forms fit narrow screens with large text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 401 }),
  );
  await openDiary(page, "/settings");
  await page.getByRole("radio", { name: "Italiano" }).click();
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
    document.documentElement.className = "light";
  });
  await page.getByRole("button", { name: it.auth.open }).click();
  const dialog = page.getByRole("dialog");
  for (const name of [it.auth.forgot, it.auth.haveCode, it.auth.back]) {
    const button = dialog.getByRole("button", { name, exact: true });
    await expect(button).toBeVisible();
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await button.click();
  }
});

test("sync requires consent, survives reload and can be paused", async ({
  page,
}) => {
  const token = "x".repeat(43);
  await page.route("**/auth/*", (route) =>
    route.fulfill({
      json: route.request().url().endsWith("/me")
        ? {
            id: "11111111-1111-4111-8111-111111111111",
            email: "member@example.test",
          }
        : { accessToken: token, expiresIn: 600 },
    }),
  );
  let pulls = 0;
  const pushed: string[] = [];
  await page.route("**/sync/**", (route) => {
    const req = route.request();
    expect(req.headers().authorization).toBe("Bearer " + token);
    if (req.method() === "POST") {
      const { changes } = req.postDataJSON() as {
        changes: { mutation: string; row: { key: string } }[];
      };
      pushed.push(...changes.map((c) => c.row.key));
      return route.fulfill({
        json: { accepted: changes.map((c) => c.mutation), conflicts: [] },
      });
    }
    pulls++;
    return route.fulfill({ json: { cursor: 0, changes: [], more: false } });
  });
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await openDiary(page, "/settings");
  await page.getByRole("radio", { name: "Italiano" }).click();
  await click(it.auth.open);
  await expect(page.getByText(it.sync.consent)).toBeVisible();
  expect(pulls).toBe(0);
  expect(pushed).toEqual([]);
  await click(it.sync.enable);
  await expect(page.getByText(it.sync.enabled)).toBeVisible();
  expect(pushed).toContain("language");
  expect(pulls).toBe(1);
  await page.reload();
  await expect.poll(() => pulls).toBe(2);
  await click(it.auth.open);
  await click(it.sync.pause);
  await expect(page.getByText(it.sync.consent)).toBeVisible();
  await page.reload();
  await click(it.auth.open);
  await expect(page.getByText(it.sync.consent)).toBeVisible();
  expect(pulls).toBe(2);
});
