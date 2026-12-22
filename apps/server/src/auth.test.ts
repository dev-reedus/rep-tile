import { expect, it } from "vitest";
import { withTestDb } from "./testDb.ts";
import { migrate } from "./migrate.ts";
import { createServer } from "./server.ts";
import type { Challenge } from "./mail.ts";

const email = "athlete@example.test";
const password = "quite long passphrase 123";
const origin = "https://app.example.test";
const dbTest = it.skipIf(!process.env.TEST_DATABASE_URL);

dbTest(
  "signup requires a one-use code, login is generic, browser refresh rotates and detects replay",
  () =>
    withTestDb(async (pool) => {
      await migrate(pool);
      const mail: Challenge[] = [];
      const app = createServer(() => Promise.resolve(), {
        pool,
        origin,
        send: (m) => {
          mail.push(m);
          return Promise.resolve();
        },
      });
      try {
        const post = (route: string, payload: object = {}, cookie = "") =>
          app.inject({
            method: "POST",
            url: "/auth/" + route,
            headers: { origin, cookie },
            payload,
          });
        const login = () => post("login", { email, password });
        const unknown = await login();
        expect(unknown.statusCode).toBe(401);
        const signup = await post("register", {
          email: email.toUpperCase(),
          language: "it",
        });
        expect(signup.statusCode).toBe(202);
        expect(mail[0]).toMatchObject({
          email,
          language: "it",
          purpose: "verify",
        });
        const token = mail[0]?.token;
        expect(token).toMatch(/^[0-9]{6}$/);
        expect(signup.body).not.toContain(token);
        expect((await login()).statusCode).toBe(401);
        expect((await post("reset", { token, password })).statusCode).toBe(400);
        expect(
          (await post("verify", { email, token, password })).statusCode,
        ).toBe(204);
        expect(
          (await post("verify", { email, token, password })).statusCode,
        ).toBe(400);
        expect((await post("register", { email })).body).toBe(signup.body);
        expect(mail).toHaveLength(1);
        expect(
          (await post("login", { email, password: "incorrect" })).body,
        ).toBe(unknown.body);
        const user = await pool.query<{ password_hash: string }>(
          "SELECT password_hash FROM users",
        );
        expect(user.rows[0]?.password_hash).toMatch(/^\$argon2id\$/);
        const first = await login();
        expect(first.statusCode).toBe(200);
        expect(first.json<unknown>()).not.toHaveProperty("refreshToken");
        const cookie = String(first.headers["set-cookie"]);
        expect(cookie).toMatch(/HttpOnly/);
        expect(cookie).toMatch(/Secure/);
        expect(cookie).toMatch(/SameSite=Strict/);
        const initial = cookie.split(";")[0];
        const me = (access: string) =>
          app.inject({
            url: "/auth/me",
            headers: { authorization: "Bearer " + access },
          });
        expect(
          (
            await me(first.json<{ accessToken: string }>().accessToken)
          ).json<unknown>(),
        ).toMatchObject({ email });
        for (const badOrigin of ["https://other.example.test", undefined]) {
          const bad = await app.inject({
            method: "POST",
            url: "/auth/refresh",
            headers: {
              cookie: initial,
              ...(badOrigin ? { origin: badOrigin } : {}),
            },
            payload: {},
          });
          expect(bad.statusCode).toBe(403);
        }
        const rotated = await post("refresh", {}, initial);
        expect(rotated.statusCode).toBe(200);
        const next = String(rotated.headers["set-cookie"]).split(";")[0];
        expect(next).not.toBe(initial);
        expect((await post("refresh", {}, initial)).statusCode).toBe(401);
        expect((await post("refresh", {}, next)).statusCode).toBe(401);
        expect(
          (await me(rotated.json<{ accessToken: string }>().accessToken))
            .statusCode,
        ).toBe(401);
      } finally {
        await app.close();
      }
    }),
);

dbTest(
  "native logout affects one device, reset revokes every remaining session, and codes expire",
  () =>
    withTestDb(async (pool) => {
      await migrate(pool);
      const mail: Challenge[] = [];
      const app = createServer(() => Promise.resolve(), {
        pool,
        origin,
        send: (m) => {
          mail.push(m);
          return Promise.resolve();
        },
      });
      try {
        const post = (route: string, payload: object) =>
          app.inject({
            method: "POST",
            url: "/auth/" + route,
            headers: {
              origin: "capacitor://localhost",
              "x-reptile-client": "native",
            },
            payload,
          });
        await post("register", { email });
        await post("verify", { email, token: mail[0]?.token, password });
        const login = async () => {
          const response = await post("login", { email, password });
          expect(response.statusCode).toBe(200);
          expect(response.headers["set-cookie"]).toBeUndefined();
          return response.json<{ refreshToken: string; accessToken: string }>();
        };
        const a = await login(),
          b = await login();
        expect(
          (await post("logout", { refreshToken: a.refreshToken })).statusCode,
        ).toBe(204);
        expect(
          (await post("refresh", { refreshToken: a.refreshToken })).statusCode,
        ).toBe(401);
        const rotated = await post("refresh", { refreshToken: b.refreshToken });
        expect(rotated.statusCode).toBe(200);
        const missing = await post("forgot", { email: "unknown@example.test" });
        expect((await post("forgot", { email })).body).toBe(missing.body);
        expect(mail).toHaveLength(2);
        const reset = {
          token: mail[1]?.token,
          password: "replacement passphrase!",
        };
        expect((await post("reset", reset)).statusCode).toBe(204);
        expect((await post("reset", reset)).statusCode).toBe(400);
        expect((await post("login", { email, password })).statusCode).toBe(401);
        expect(
          (await post("login", { email, password: reset.password })).statusCode,
        ).toBe(200);
        expect(
          (
            await post("refresh", {
              refreshToken: rotated.json<{ refreshToken: string }>()
                .refreshToken,
            })
          ).statusCode,
        ).toBe(401);
        await post("forgot", { email });
        await pool.query(
          "UPDATE auth_codes SET expires_at=now()-interval '1 minute'",
        );
        expect(
          (await post("reset", { token: mail[2]?.token, password })).statusCode,
        ).toBe(400);
      } finally {
        await app.close();
      }
    }),
);

dbTest(
  "limits credential attempts and separates native and browser requests",
  () =>
    withTestDb(async (pool) => {
      const app = createServer(() => Promise.resolve(), {
        pool,
        origin,
        send: () => Promise.resolve(),
      });
      try {
        const nativeRequest = (source: string) =>
          app.inject({
            method: "POST",
            url: "/auth/refresh",
            headers: {
              origin: source,
              "x-reptile-client": "native",
              cookie: "__Host-reptile=" + "a".repeat(43),
            },
            payload: {},
          });
        expect((await nativeRequest(origin)).statusCode).toBe(403);
        const missing = await nativeRequest("capacitor://localhost");
        expect(missing.headers["access-control-allow-origin"]).toBe(
          "capacitor://localhost",
        );
        expect(missing.statusCode).toBe(400);
        const attempt = () =>
          app.inject({
            method: "POST",
            url: "/auth/login",
            headers: { origin },
            payload: {},
          });
        for (let i = 0; i < 10; i++)
          expect((await attempt()).statusCode).toBe(400);
        expect((await attempt()).statusCode).toBe(429);
      } finally {
        await app.close();
      }
    }),
);

dbTest(
  "concurrent rotation revokes only the replayed session and expired tokens fail before cleanup",
  () =>
    withTestDb(async (pool) => {
      await migrate(pool);
      const { issueCode, complete, login, redeem, account, pruneExpired } =
        await import("./authStore.ts");
      const request = { email, language: "en", purpose: "verify" } as const;
      const message = await issueCode(pool, request);
      if (!message) throw Error("No verification code");
      expect(await issueCode(pool, request)).toBeNull();
      expect(
        await complete(pool, { ...request, token: message.token, password }),
      ).toBe(true);
      const first = await login(pool, email, password);
      const other = await login(pool, email, password);
      if (!first || !other) throw Error("Missing session");
      const results = await Promise.all([
        redeem(pool, first.refreshToken, false),
        redeem(pool, first.refreshToken, false),
      ]);
      expect(results.filter(Boolean)).toHaveLength(1);
      const winner = results.find((item) => item !== null);
      if (!winner) throw Error("No refresh succeeded");
      expect(await account(pool, winner.accessToken)).toBeUndefined();
      expect(await account(pool, other.accessToken)).toMatchObject({ email });
      await pool.query("UPDATE auth_sessions SET access_expires_at=now()");
      expect(await account(pool, other.accessToken)).toBeUndefined();
      await pool.query("UPDATE auth_sessions SET expires_at=now()");
      expect(await redeem(pool, other.refreshToken, false)).toBeNull();
      await pruneExpired(pool);
      expect((await pool.query("SELECT FROM auth_refresh")).rowCount).toBe(0);
    }),
);

dbTest(
  "enforces registration policy on issue and verification while preserving recovery",
  () =>
    withTestDb(async (pool) => {
      await migrate(pool);
      const mail: Challenge[] = [];
      const code = "private-invitation-code";
      const server = (registration: import("./config.ts").RegistrationPolicy) =>
        createServer(() => Promise.resolve(), {
          pool,
          origin,
          registration,
          send: (msg) => {
            mail.push(msg);
            return Promise.resolve();
          },
        });
      const invite = server({ mode: "invite", code });
      const closed = server({ mode: "closed" });
      const post = (app: typeof invite, route: string, payload: object) =>
        app.inject({
          method: "POST",
          url: "/auth/" + route,
          headers: { origin },
          payload,
        });
      try {
        const info = await invite.inject({ url: "/server/info" });
        expect(info.body).not.toContain(code);
        expect(info.json<unknown>()).toMatchObject({
          features: { registration: true, invitationRequired: true },
        });
        expect(
          (await closed.inject({ url: "/server/info" })).json<unknown>(),
        ).toMatchObject({
          features: { registration: false, accounts: true, sync: true },
        });
        expect((await post(closed, "register", { email })).statusCode).toBe(
          403,
        );
        for (const inviteCode of [undefined, "incorrect", code + "x"]) {
          const denied = await post(invite, "register", { email, inviteCode });
          expect(denied.statusCode).toBe(403);
          expect(denied.body).not.toContain(code);
        }
        expect(mail).toHaveLength(0);
        expect(
          (await post(invite, "register", { email, inviteCode: code }))
            .statusCode,
        ).toBe(202);
        expect(mail).toHaveLength(1);
        expect(mail[0]).not.toHaveProperty("inviteCode");
        const verify = { email, token: mail[0]?.token, password };
        expect((await post(closed, "verify", verify)).statusCode).toBe(403);
        expect((await post(invite, "verify", verify)).statusCode).toBe(403);
        expect(
          (await post(invite, "verify", { ...verify, inviteCode: code }))
            .statusCode,
        ).toBe(204);
        expect(
          (await post(closed, "login", { email, password })).statusCode,
        ).toBe(200);
        expect((await post(closed, "forgot", { email })).statusCode).toBe(202);
        expect(
          (await post(closed, "reset", { token: mail[1]?.token, password }))
            .statusCode,
        ).toBe(204);
      } finally {
        await invite.close();
        await closed.close();
      }
    }),
);

dbTest(
  "registration binds codes to email, caps concurrent tries and resets on reissue",
  () =>
    withTestDb(async (pool) => {
      await migrate(pool);
      const { issueCode, complete } = await import("./authStore.ts");
      const request = { email, language: "en", purpose: "verify" } as const;
      const message = await issueCode(pool, request);
      if (!message) throw Error("missing challenge");
      const submit = (token: string, address = email) =>
        complete(pool, { ...request, email: address, token, password });
      expect(await submit(message.token, "different@example.test")).toBe(false);
      const wrong = message.token === "000000" ? "000001" : "000000";
      await Promise.all(Array.from({ length: 8 }, () => submit(wrong)));
      expect(await submit(message.token)).toBe(false);
      const result = await pool.query(
        "SELECT attempts,expires_at-issued_at=interval '10 minutes' AS lifetime FROM auth_codes",
      );
      expect(result.rows).toEqual([{ attempts: 5, lifetime: true }]);
      expect(await issueCode(pool, request)).toBeNull();
      await pool.query(
        "UPDATE auth_codes SET issued_at=now()-interval '61 seconds'",
      );
      const fresh = await issueCode(pool, request);
      if (!fresh) throw Error("missing replacement");
      expect(await submit(fresh.token)).toBe(true);
    }),
);
