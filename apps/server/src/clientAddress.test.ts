import { Pool } from "pg";
import { expect, it } from "vitest";
import { parseConfig } from "./config.ts";
import { createServer } from "./server.ts";

const peer = "192.0.2.10";
const peer6 = "2001:db8:1::10";
const first = "198.51.100.1";
const second = "198.51.100.2";
const origin = "https://app.example.test";

function settings(addresses = "", header = "") {
  return parseConfig({
    DATABASE_URL: "postgres://localhost/reptile",
    WEB_ORIGIN: origin,
    MAIL_FROM: "sender@example.test",
    RESEND_API_KEY: "test",
    REPTILE_TRUSTED_PROXIES: addresses,
    REPTILE_CLIENT_IP_HEADER: header,
  }).auth?.clientAddress;
}

function fixture(header = "") {
  // Requests require no database connection or real account.
  const pool = new Pool();
  const app = createServer(() => Promise.resolve(), {
    origin,
    pool,
    send: () => Promise.resolve(),
    clientAddress: header ? settings(peer + ", " + peer6, header) : settings(),
  });
  return {
    app,
    remaining: async (
      remoteAddress: string,
      headers: Record<string, string> = {},
    ) => {
      const response = await app.inject({
        url: "/account/export",
        remoteAddress,
        headers,
      });
      expect(response.statusCode).toBe(401);
      return Number(response.headers["x-ratelimit-remaining"]);
    },
    close: async () => {
      await app.close();
      await pool.end();
    },
  };
}

it("defaults to direct connections and rejects ambiguous proxy settings", () => {
  expect(settings()).toBeUndefined();
  expect(() => settings(peer)).toThrow("REPTILE_CLIENT_IP_HEADER");
  expect(() => settings("", "X-Real-IP")).toThrow("REPTILE_TRUSTED_PROXIES");
  expect(() => settings(peer, "Authorization")).toThrow(
    "REPTILE_CLIENT_IP_HEADER",
  );
  for (const value of [
    "*",
    "0.0.0.0",
    "::",
    "192.0.2.0/24",
    "proxy",
    "fe80::1%eth0",
    peer + ",",
  ]) {
    expect(() => settings(value, "X-Forwarded-For")).toThrow(
      "Invalid REPTILE_TRUSTED_PROXIES",
    );
  }
});

it("uses the connection address by default, regardless of proxy headers", async () => {
  const { remaining, close } = fixture();
  try {
    expect(await remaining(peer)).toBe(4);
    expect(
      await remaining(peer, {
        "cf-connecting-ip": first,
        "x-forwarded-for": second,
      }),
    ).toBe(3);
    expect(await remaining(first)).toBe(4);
  } finally {
    await close();
  }
});

it.each(["CF-Connecting-IP", "X-Forwarded-For", "X-Real-IP"])(
  "separates clients behind exact trusted peers using %s",
  async (header) => {
    const { remaining, close } = fixture(header);
    try {
      expect(await remaining(peer, { [header]: first })).toBe(4);
      expect(await remaining(peer, { [header]: second })).toBe(4);
      expect(await remaining("::ffff:" + peer, { [header]: first })).toBe(3);
      expect(await remaining(peer6, { [header]: first })).toBe(2);
      // A neighbouring peer is outside the allowlist even within the same /64.
      expect(await remaining("2001:db8:1::11", { [header]: first })).toBe(4);
      expect(await remaining("2001:db8:1::11", { [header]: second })).toBe(3);
    } finally {
      await close();
    }
  },
);

it("uses the peer quota for missing, malformed, multiple or unselected addresses", async () => {
  const { remaining, close } = fixture("X-Forwarded-For");
  try {
    expect(await remaining(peer)).toBe(4);
    expect(await remaining(peer, { "x-forwarded-for": "bad" })).toBe(3);
    expect(
      await remaining(peer, { "x-forwarded-for": first + ", " + second }),
    ).toBe(2);
    expect(await remaining(peer, { "cf-connecting-ip": first })).toBe(1);
    expect(await remaining(peer, { "x-forwarded-for": "fe80::1%eth0" })).toBe(
      0,
    );
  } finally {
    await close();
  }
});

it("retains IPv6 /64 grouping and independent limits on credential routes", async () => {
  const { app, close } = fixture("CF-Connecting-IP");
  const request = (ip: string) =>
    app.inject({
      method: "POST",
      url: "/auth/login",
      remoteAddress: peer,
      headers: { origin, "cf-connecting-ip": ip },
      payload: {},
    });
  try {
    for (let i = 0; i < 10; i++)
      expect((await request("2001:db8:2::1")).statusCode).toBe(400);
    const limited = await request("2001:db8:2::2");
    expect(limited.statusCode).toBe(429);
    expect(limited.json<unknown>()).toEqual({ error: "rate_limited" });
    expect((await request("2001:db8:3::1")).statusCode).toBe(400);
  } finally {
    await close();
  }
});

it("keeps origin checks and browser cookie rules independent of proxy identity", async () => {
  const { app, close } = fixture("X-Real-IP");
  const headers = {
    "x-real-ip": first,
    "x-forwarded-host": "app.example.test",
    "x-forwarded-proto": "https",
    cookie: "__Host-reptile=" + "a".repeat(43),
  };
  try {
    for (const extra of [
      {},
      { origin: "https://other.example.test" },
      { origin, "x-reptile-client": "native" },
    ]) {
      const result = await app.inject({
        method: "POST",
        remoteAddress: peer,
        url: "/auth/refresh",
        headers: { ...headers, ...extra },
        payload: {},
      });
      expect(result.statusCode).toBe(403);
      expect(result.json<unknown>()).toEqual({ error: "forbidden" });
      expect(result.headers["set-cookie"]).toBeUndefined();
    }
  } finally {
    await close();
  }
});
