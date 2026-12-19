import { Pool } from "pg";
import manifest from "../package.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import { createServer } from "./server.ts";
import { parseConfig } from "./config.ts";

describe("API startup", () => {
  it("binds to loopback by default and requires an explicit database", () => {
    expect(
      parseConfig({ DATABASE_URL: "postgresql://localhost/reptile" }),
    ).toMatchObject({ host: "127.0.0.1", port: 3001 });
    expect(() => parseConfig({})).toThrow();
    expect(() =>
      parseConfig({ DATABASE_URL: "bad-password@invalid host" }),
    ).toThrow("Invalid server configuration for DATABASE_URL");
    expect(() =>
      parseConfig({ DATABASE_URL: "https://example.test/db" }),
    ).toThrow();
    expect(() =>
      parseConfig({ DATABASE_URL: "postgres://localhost/reptile", PORT: "0" }),
    ).toThrow();
  });
  it("reports database outages without disclosing details and recovers", async () => {
    let offline = true;
    const server = createServer(() =>
      offline
        ? Promise.reject(new Error("database credentials"))
        : Promise.resolve(),
    );
    try {
      const failed = await server.inject({ url: "/health" });
      expect(failed.statusCode).toBe(503);
      expect(failed.json<unknown>()).toEqual({ status: "unavailable" });
      expect(failed.headers["cache-control"]).toBe("no-store");
      offline = false;
      const ok = await server.inject({ url: "/health" });
      expect(ok.statusCode).toBe(200);
      expect(ok.json<unknown>()).toEqual({ status: "ok" });
    } finally {
      await server.close();
    }
  });
});

it("enables accounts only with complete mail settings and an exact web origin", () => {
  const base = { DATABASE_URL: "postgres://localhost/reptile" };
  expect(parseConfig(base).auth).toBeUndefined();
  const env = {
    ...base,
    RESEND_API_KEY: "test",
    MAIL_FROM: "accounts@example.test",
  };
  for (const WEB_ORIGIN of [
    undefined,
    "http://example.test",
    "https://example.test/path",
    "*",
  ]) {
    expect(() => parseConfig({ ...env, WEB_ORIGIN })).toThrow();
  }
  expect(
    parseConfig({ ...env, WEB_ORIGIN: "https://example.test" }).auth?.origin,
  ).toBe("https://example.test");
});

it("allows only native authentication requests in backend-only mode", async () => {
  const config = parseConfig({
    DATABASE_URL: "postgres://localhost/reptile",
    WEB_ORIGIN: "native-only",
    REPTILE_SERVER_NAME: "  Home gym  ",
    RESEND_API_KEY: "test",
    MAIL_FROM: "accounts@example.test",
  });
  expect(config.auth?.origin).toBeNull();
  const pool = new Pool();
  const app = createServer(
    () => Promise.resolve(),
    {
      pool,
      origin: null,
      send: () => Promise.resolve(),
    },
    config.serverName,
  );
  try {
    const info = await app.inject({
      url: "/server/info",
      headers: { origin: "capacitor://localhost" },
    });
    expect(info.json<unknown>()).toMatchObject({
      name: "Home gym",
      features: {
        accounts: true,
        registration: true,
        sync: true,
        accountDeletion: true,
      },
    });
    const login = (headers: Record<string, string>) =>
      app.inject({ method: "POST", url: "/auth/login", headers, payload: {} });
    const native = { "x-reptile-client": "native" };
    for (const origin of ["capacitor://localhost", "https://localhost"]) {
      const result = await login({ ...native, origin });
      expect(result.statusCode).toBe(400);
      expect(result.headers["access-control-allow-origin"]).toBe(origin);
    }
    expect((await login(native)).statusCode).toBe(400);
    expect((await login({})).statusCode).toBe(403);
    const origin = "https://app.example.test";
    expect((await login({ origin })).statusCode).toBe(403);
    const rejected = await login({ origin, ...native });
    expect(rejected.statusCode).toBe(403);
    expect(rejected.headers["access-control-allow-origin"]).toBeUndefined();
  } finally {
    await app.close();
    await pool.end();
  }
});

it("reports public capabilities without credentials or database access", async () => {
  const app = createServer(() => Promise.reject(Error("offline")));
  try {
    const response = await app.inject({ url: "/server/info" });
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.headers["access-control-allow-origin"]).toBe("*");
    expect(response.json<unknown>()).toEqual({
      service: "reptile",
      name: "RepTile",
      version: manifest.version,
      apiVersion: 1,
      features: {
        accounts: false,
        registration: false,
        invitationRequired: false,
        sync: false,
        accountDeletion: false,
      },
    });
  } finally {
    await app.close();
  }
});

it("defaults to open registration and rejects unsafe invitation settings", () => {
  const env = {
    DATABASE_URL: "postgres://localhost/reptile",
    WEB_ORIGIN: "native-only",
    MAIL_FROM: "sender@example.test",
    RESEND_API_KEY: "test",
  };
  expect(parseConfig(env).auth?.registration).toEqual({ mode: "open" });
  expect(
    parseConfig({ ...env, REPTILE_REGISTRATION: "closed" }).auth?.registration,
  ).toEqual({ mode: "closed" });
  const invite = "a".repeat(32);
  expect(
    parseConfig({
      ...env,
      REPTILE_REGISTRATION: "invite",
      REPTILE_INVITE_CODE: invite,
    }).auth?.registration,
  ).toEqual({ mode: "invite", code: invite });
  for (const settings of [
    { REPTILE_REGISTRATION: "invalid" },
    { REPTILE_REGISTRATION: "invite" },
    { REPTILE_REGISTRATION: "invite", REPTILE_INVITE_CODE: "short" },
    { REPTILE_INVITE_CODE: invite },
  ])
    expect(() => parseConfig({ ...env, ...settings })).toThrow(/REPTILE_/);
});
