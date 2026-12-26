import { expect, it } from "vitest";
import { migrate } from "./migrate.ts";
import { withTestDb } from "./testDb.ts";
import { createServer } from "./server.ts";
import { complete, issueCode, login, pruneExpired } from "./authStore.ts";
import { parseConfig } from "./config.ts";

const origin = "https://app.example.test";
const password = "example long passphrase";
const databaseTest = it.skipIf(!process.env.TEST_DATABASE_URL);

it("uses the configured web domain and accepts only explicit native app origins", () => {
  const settings = {
    WEB_ORIGIN: "native-only",
    DATABASE_URL: "postgres://localhost/reptile",
    MAIL_FROM: "mail@example.test",
    RESEND_API_KEY: "test",
  };
  expect(parseConfig(settings).auth?.passkeyOrigin).toBeNull();
  const android = "android:apk-key-hash:" + "a".repeat(43);
  expect(
    parseConfig({
      ...settings,
      REPTILE_PASSKEY_ORIGIN: origin,
      REPTILE_ANDROID_ORIGINS: android,
    }).auth,
  ).toMatchObject({ passkeyOrigin: origin, androidOrigins: [android] });
  expect(() =>
    parseConfig({ ...settings, REPTILE_ANDROID_ORIGINS: "*" }),
  ).toThrow("REPTILE_ANDROID_ORIGINS");
  expect(() =>
    parseConfig({
      ...settings,
      REPTILE_PASSKEY_ORIGIN: "https://example.test/other",
    }),
  ).toThrow("REPTILE_PASSKEY_ORIGIN");
});

databaseTest(
  "limits passkey management to the owner, binds enrollment to a confirmed session and revokes keys on recovery",
  () =>
    withTestDb(async (pool) => {
      await migrate(pool);
      const app = createServer(() => Promise.resolve(), {
        pool,
        origin,
        send: () => Promise.resolve(),
      });
      async function signup(email: string) {
        const code = await issueCode(pool, {
          email,
          purpose: "verify",
          language: "en",
        });
        if (!code) throw Error("missing signup code");
        await complete(pool, {
          purpose: "verify",
          email,
          password,
          token: code.token,
        });
        const session = await login(pool, email, password);
        if (!session) throw Error("missing session");
        return session.accessToken;
      }
      try {
        const email = "one@example.test";
        const owner = await signup(email);
        const other = await signup("two@example.test");
        const post = (route: string, token: string, payload: object) =>
          app.inject({
            method: "POST",
            url: "/auth/passkeys/" + route,
            headers: { origin, authorization: "Bearer " + token },
            payload,
          });
        const list = (token: string) =>
          app.inject({
            url: "/auth/passkeys",
            headers: { authorization: "Bearer " + token },
          });
        const id = "YWJj";
        await pool.query(
          "INSERT INTO passkeys(id,user_id,rp_id,public_key,counter,label) SELECT $1,id,'app.example.test',$2,0,'Phone' FROM users WHERE email=$3",
          [id, Buffer.from("fixture"), email],
        );
        expect((await list(owner)).json<unknown>()).toEqual([
          expect.objectContaining({ id, label: "Phone" }),
        ]);
        expect((await list(other)).json<unknown>()).toEqual([]);
        expect(
          (await post("rename", other, { id, label: "Other" })).statusCode,
        ).toBe(400);
        expect((await post("remove", other, { id, password })).statusCode).toBe(
          400,
        );
        expect(
          (await post("remove", owner, { id, password: "incorrect" }))
            .statusCode,
        ).toBe(403);
        expect(
          (await post("add/options", owner, { password: "incorrect" }))
            .statusCode,
        ).toBe(403);
        const result = await post("add/options", owner, { password });
        expect(result.statusCode).toBe(200);
        const { challenge } = result.json<{ challenge: string }>();
        const proof = {
          challenge,
          label: "New",
          credential: {
            id,
            rawId: id,
            type: "public-key",
            response: { clientDataJSON: id, attestationObject: id },
          },
        };
        expect((await post("add", other, proof)).statusCode).toBe(400);
        expect(
          (
            await pool.query(
              "SELECT FROM passkey_challenges WHERE challenge=$1",
              [challenge],
            )
          ).rowCount,
        ).toBe(1);
        const reset = await issueCode(pool, {
          email,
          language: "en",
          purpose: "reset",
        });
        if (!reset) throw Error("missing reset");
        expect(
          await complete(pool, {
            purpose: "reset",
            token: reset.token,
            password: "replacement test passphrase",
          }),
        ).toBe(true);
        expect((await pool.query("SELECT FROM passkeys")).rowCount).toBe(0);
        expect(
          (await pool.query("SELECT FROM passkey_challenges")).rowCount,
        ).toBe(0);
        expect((await list(owner)).statusCode).toBe(401);
      } finally {
        await app.close();
      }
    }),
);

databaseTest(
  "login challenges are anonymous, expire and are consumed on failed verification",
  () =>
    withTestDb(async (pool) => {
      await migrate(pool);
      const app = createServer(() => Promise.resolve(), {
        pool,
        origin,
        send: () => Promise.resolve(),
      });
      try {
        const options = () =>
          app.inject({
            method: "POST",
            url: "/auth/passkeys/login/options",
            headers: { origin },
            payload: {},
          });
        const first = (await options()).json<{ challenge: string }>();
        expect(first).toMatchObject({
          rpId: "app.example.test",
          userVerification: "required",
        });
        expect(first).not.toHaveProperty("allowCredentials");
        const id = "YWJj";
        const rejected = await app.inject({
          method: "POST",
          url: "/auth/passkeys/login",
          headers: { origin },
          payload: {
            challenge: first.challenge,
            credential: {
              id,
              rawId: id,
              type: "public-key",
              response: {
                clientDataJSON: id,
                authenticatorData: id,
                userHandle: id,
                signature: id,
              },
            },
          },
        });
        expect(rejected.statusCode).toBe(401);
        expect(
          (await pool.query("SELECT FROM passkey_challenges")).rowCount,
        ).toBe(0);
        await options();
        await pool.query(
          "UPDATE passkey_challenges SET expires_at=now()-interval '1 minute'",
        );
        await pruneExpired(pool);
        expect(
          (await pool.query("SELECT FROM passkey_challenges")).rowCount,
        ).toBe(0);
      } finally {
        await app.close();
      }
    }),
);
