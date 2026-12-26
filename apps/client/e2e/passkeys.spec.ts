import { expect, test } from "@playwright/test";
import { openDiary } from "./helpers.ts";
import en from "../src/i18n/en.json" with { type: "json" };

test.use({ serviceWorkers: "block" });
test("register, rename, sign in with a discoverable passkey and revoke it", async ({
  page,
  baseURL,
}, info) => {
  test.skip(
    info.project.name !== "chromium-desktop" || !process.env.TEST_DATABASE_URL,
    "Requires Chromium CDP and a disposable PostgreSQL schema",
  );
  const { withTestDb } = await import("../../server/src/testDb.ts");
  const { createServer } = await import("../../server/src/server.ts");
  const { migrate } = await import("../../server/src/migrate.ts");
  const { issueCode, complete } = await import("../../server/src/authStore.ts");
  const client = await page.context().newCDPSession(page);
  await client.send("WebAuthn.enable");
  await client.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await withTestDb(async (pool) => {
    await migrate(pool);
    const email = "lifter@example.test";
    const password = "A test-only passphrase";
    const issued = await issueCode(pool, {
      purpose: "verify",
      email,
      language: "en",
    });
    if (!issued) throw Error("Registration code missing");
    await complete(pool, {
      purpose: "verify",
      email,
      password,
      token: issued.token,
    });
    const origin = baseURL ?? "http://localhost:4173";
    const app = createServer(() => Promise.resolve(), {
      pool,
      origin,
      send: () => Promise.resolve(),
    });
    try {
      const api = await app.listen({ host: "127.0.0.1", port: 0 });
      await page.route(/\/(auth\/|server\/info)/, async (route) => {
        const req = route.request();
        const url = api + new URL(req.url()).pathname;
        const response = await route.fetch({
          url,
          headers: { ...(await req.allHeaders()), origin },
        });
        await route.fulfill({ response });
      });
      const button = (name: string) =>
        page.getByRole("button", { name, exact: true });
      const fill = (name: string, value: string) =>
        page.getByLabel(name, { exact: true }).fill(value);
      await openDiary(page, "/settings");
      await button(en.auth.open).click();
      await fill(en.auth.email, email);
      await fill(en.auth.password, password);
      await button(en.auth.login).click();
      await button(en.auth.passkeys).click();
      await button(en.passkeys.add).click();
      await fill(en.passkeys.label, "Laptop");
      await fill(en.auth.password, password);
      await button(en.passkeys.create).click();
      await expect(page.getByText("Laptop", { exact: true })).toBeVisible();
      await button(en.passkeys.rename).click();
      await fill(en.passkeys.label, "Desktop");
      await button(en.common.save).click();
      await expect(page.getByText("Desktop", { exact: true })).toBeVisible();
      await button(en.auth.back).click();
      await button(en.auth.logout).click();
      await button(en.auth.logoutKeep).click();
      const received = page.waitForRequest((r) =>
        r.url().endsWith("/auth/passkeys/login"),
      );
      await button(en.passkeys.login).click();
      await expect(page.getByText(email, { exact: true })).toBeVisible();
      const replay = await app.inject({
        method: "POST",
        url: "/auth/passkeys/login",
        headers: { origin, "content-type": "application/json" },
        payload: (await received).postData() ?? "",
      });
      expect(replay.statusCode).toBe(401);
      await button(en.auth.passkeys).click();
      await button(en.passkeys.remove).click();
      await fill(en.auth.password, password);
      await button(en.passkeys.confirm).click();
      await expect(page.getByText(en.passkeys.empty)).toBeVisible();
      await button(en.auth.back).click();
      await button(en.auth.logout).click();
      await button(en.auth.logoutKeep).click();
      await button(en.passkeys.login).click();
      await expect(page.getByText(en.auth.passkeyFailed)).toBeVisible();
      await expect(button(en.auth.login)).toBeEnabled();
    } finally {
      await app.close();
    }
  });
});
