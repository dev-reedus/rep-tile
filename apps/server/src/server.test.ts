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
