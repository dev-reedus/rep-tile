import { readFile } from "node:fs/promises";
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
  await expect(
    page.getByRole("checkbox", { name: en.auth.wipe }),
  ).not.toBeChecked();
  expect(calls).not.toContain("/auth/logout");
  await button(en.auth.logoutKeep).click();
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

for (const action of ["logout", "delete"] as const) {
  test(
    action === "logout"
      ? "sign-out can remove the local diary and restart onboarding"
      : "server export downloads JSON and deletion requires the password and keeps the local diary by default",
    async ({ page }) => {
      const token = "x".repeat(43);
      let signed = true;
      const file = {
        app: "reptile",
        format_version: 3,
        schema_version: 8,
        exported_at: "2026-03-01T10:00:00.000Z",
        data: {
          plans: [],
          plan_routines: [],
          routines: [],
          routine_exercises: [],
          workouts: [],
          workout_exercises: [],
          sets: [],
          settings: [],
          exercises: [],
        },
      };
      await page.route("**/auth/*", (route) => {
        const url = route.request().url();
        if (url.endsWith("/logout")) {
          signed = false;
          return route.fulfill({ status: 204 });
        }
        if (!signed) return route.fulfill({ status: 401 });
        return route.fulfill({
          json: url.endsWith("/me")
            ? {
                id: "11111111-1111-4111-8111-111111111111",
                email: "member@example.test",
              }
            : { accessToken: token, expiresIn: 600 },
        });
      });
      await page.route("**/account/*", (route) => {
        expect(route.request().headers().authorization).toBe("Bearer " + token);
        if (route.request().url().endsWith("/export"))
          return route.fulfill({ json: file });
        const body = route.request().postDataJSON() as { password: string };
        if (body.password !== "correct password")
          return route.fulfill({ status: 403 });
        signed = false;
        return route.fulfill({ status: 204 });
      });
      const click = async (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      await openDiary(page, "/settings");
      await page.getByRole("radio", { name: "Italiano" }).click();
      await click(it.auth.open);
      if (action === "delete") {
        const [download] = await Promise.all([
          page.waitForEvent("download"),
          click(it.auth.export),
        ]);
        expect(download.suggestedFilename()).toMatch(
          /^reptile-server-.*\.json$/,
        );
        expect(
          JSON.parse(await readFile(await download.path(), "utf8")),
        ).toEqual(file);
        await click(it.auth.delete);
        await expect(
          page.getByRole("checkbox", { name: it.auth.wipe }),
        ).not.toBeChecked();
        const field = page.getByLabel(it.auth.password, { exact: true });
        await field.fill("wrong");
        await click(it.auth.deleteConfirm);
        await expect(page.getByRole("alert")).toHaveText(
          it.auth.incorrectPassword,
        );
        await field.fill("correct password");
        await click(it.auth.deleteConfirm);
        await expect(page.getByText(it.auth.deleted)).toBeVisible();
        await page.reload();
        await expect(
          page.getByRole("radio", { name: "Italiano" }),
        ).toBeChecked();
      } else {
        await click(it.auth.logout);
        await page.getByRole("checkbox", { name: it.auth.wipe }).check();
        await expect(page.getByText(it.auth.wipeWarning)).toBeVisible();
        await click(it.auth.logoutWipe);
        await expect(
          page.getByRole("button", { name: en.welcome.offline }),
        ).toBeVisible();
      }
      expect(signed).toBe(false);
    },
  );
}

test("signup accepts six digits including a leading zero on a narrow phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route("**/server/info", (route) =>
    route.fulfill({
      json: {
        service: "reptile",
        name: "Test",
        version: "1",
        apiVersion: 1,
        features: {
          accounts: true,
          sync: true,
          accountDeletion: true,
          registration: true,
          invitationRequired: false,
        },
      },
    }),
  );
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 401 }),
  );
  await page.route("**/auth/register", (route) =>
    route.fulfill({ status: 202 }),
  );
  await page.route("**/auth/verify", (route) => route.fulfill({ status: 204 }));
  await openDiary(page, "/settings");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button(en.auth.open).click();
  await button(en.auth.register).click();
  const email = "athlete@example.test";
  await page.getByLabel(en.auth.email, { exact: true }).fill(email);
  await button(en.auth.send).click();
  const input = page.getByLabel(en.auth.code, { exact: true });
  await expect(input).toHaveAttribute("autocomplete", "one-time-code");
  await input.fill("012345");
  await expect(input).toHaveValue("012345");
  const password = "long test password";
  await page.getByLabel(/New password/).fill(password);
  const request = page.waitForRequest("**/auth/verify");
  await button(en.auth.verify).click();
  expect((await request).postDataJSON()).toEqual({
    email,
    password,
    token: "012345",
  });
  await expect(page.getByText(en.auth.created)).toBeVisible();
});

test("switching accounts keeps the original diary private from the second account's sync and deletion", async ({
  page,
}) => {
  const first = {
    id: "11111111-1111-4111-8111-111111111111",
    email: "first@example.test",
  };
  const second = {
    id: "22222222-2222-4222-8222-222222222222",
    email: "second@example.test",
  };
  let profile = first;
  await page.route("**/auth/*", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/auth/logout") return route.fulfill({ status: 204 });
    if (path === "/auth/login") {
      const { email } = route.request().postDataJSON() as { email: string };
      profile = email === first.email ? first : second;
    }
    return route.fulfill({
      json:
        path === "/auth/me"
          ? profile
          : {
              accessToken: (profile === first ? "a" : "b").repeat(43),
              expiresIn: 600,
            },
    });
  });
  await page.route("**/account/*", (route) => {
    expect(profile).toBe(second);
    return route.fulfill({ status: 204 });
  });
  const synced: string[] = [];
  await page.route("**/sync/**", (route) => {
    synced.push(profile.email);
    const req = route.request();
    if (req.method() === "POST") {
      const { changes } = req.postDataJSON() as {
        changes: { mutation: string }[];
      };
      return route.fulfill({
        json: { accepted: changes.map((c) => c.mutation), conflicts: [] },
      });
    }
    return route.fulfill({ json: { cursor: 0, changes: [], more: false } });
  });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const password = page.getByLabel(en.auth.password, { exact: true });
  async function login(email: string) {
    await page.getByLabel(en.auth.email, { exact: true }).fill(email);
    await password.fill("test passphrase");
    await button(en.auth.login).click();
    await expect(page.getByText(email)).toBeVisible();
  }
  await openDiary(page, "/settings");
  await button(en.auth.open).click();
  await button(en.sync.enable).click();
  await expect(page.getByText(en.sync.enabled)).toBeVisible();
  await button(en.auth.logout).click();
  await button(en.auth.logoutKeep).click();
  await login(second.email);
  await page.reload();
  await button(en.auth.open).click();
  await expect(page.getByText(en.sync.other)).toBeVisible();
  await expect(button(en.sync.enable)).toHaveCount(0);
  await button(en.auth.delete).click();
  await password.fill("test passphrase");
  await expect(page.getByRole("checkbox", { name: en.auth.wipe })).toHaveCount(
    0,
  );
  await button(en.auth.deleteConfirm).click();
  await expect(page.getByText(en.auth.deleted)).toBeVisible();
  await login(first.email);
  await expect(page.getByText(en.sync.consent)).toBeVisible();
  await expect(button(en.sync.enable)).toBeVisible();
  expect(synced).toContain(first.email);
  expect(synced).not.toContain(second.email);
});
