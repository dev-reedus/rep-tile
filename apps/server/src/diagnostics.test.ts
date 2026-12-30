import { Writable } from "node:stream";
import { Pool } from "pg";
import { expect, it, vi } from "vitest";
import { createEventWriter } from "./events.ts";
import { createServer } from "./server.ts";
import { migrate } from "./migrate.ts";
import { withTestDb } from "./testDb.ts";

const origin = "https://app.example.test";
const incomingId = "11111111-2222-4333-8444-555555555555";
const headers = {
  origin,
  "x-request-id": incomingId,
  authorization: "Bearer " + "x".repeat(43),
  cookie: "session=private-cookie",
};

function capture() {
  const lines: string[] = [];
  const events = createEventWriter(
    new Writable({
      decodeStrings: false,
      write(line: string, _encoding, done) {
        lines.push(line);
        done();
      },
    }),
  );
  return { events, lines };
}

it("correlates account and sync failures without trusting inbound IDs or logging request data", async () => {
  const { events, lines } = capture();
  const pool = new Pool();
  vi.spyOn(pool, "query").mockRejectedValue(
    Object.assign(Error("private SQL"), { code: "57014" }),
  );
  const app = createServer(() => Promise.resolve(), {
    pool,
    events,
    origin,
    send: () => Promise.resolve(),
  });
  try {
    const ids = new Set<string>();
    for (const [url, event] of [
      ["/auth/me", "account.request.failed"],
      ["/sync/pull?since=private-query", "sync.pull.failed"],
      ["/sync/push", "sync.push.failed"],
      ["/sync/push", "sync.push.failed"],
    ] as const) {
      const post = url === "/sync/push";
      const result = await app.inject({
        method: post ? "POST" : "GET",
        url,
        headers,
        ...(post ? { payload: { notes: "private workout" } } : {}),
      });
      expect(result.statusCode).toBe(500);
      expect(result.json<unknown>()).toEqual({ error: "unavailable" });
      const id = String(result.headers["x-request-id"]);
      expect(id).toMatch(/^[a-f0-9-]{36}$/);
      expect(id).not.toBe(incomingId);
      expect(ids.has(id)).toBe(false);
      ids.add(id);
      expect(result.headers["access-control-expose-headers"]).toMatch(
        /x-request-id/i,
      );
      if (ids.size <= 3) {
        const record: unknown = JSON.parse(lines.at(-1) ?? "");
        expect(record).toMatchObject({
          event,
          code: "DB_QUERY_CANCELLED",
          requestId: id,
        });
        expect(record).toHaveProperty("durationMs");
      }
    }
    expect(lines).toHaveLength(3);
    events.flush();
    expect(lines).toHaveLength(4);
    const summary: unknown = JSON.parse(lines[3] ?? "");
    expect(summary).toMatchObject({ event: "sync.push.failed", repeated: 1 });
    expect(summary).not.toHaveProperty("requestId");
    expect(summary).not.toHaveProperty("durationMs");
    expect(lines.join("")).not.toMatch(/private|Bearer|xxxxx|11111111/);
  } finally {
    await app.close();
    await pool.end();
  }
});

it("counts denied requests in RAM without writing access or denial logs", async () => {
  const { events, lines } = capture();
  const pool = new Pool();
  const app = createServer(() => Promise.resolve(), {
    pool,
    events,
    origin,
    send: () => Promise.resolve(),
  });
  try {
    await app.inject({ url: "/server/info" });
    await app.inject({
      method: "POST",
      url: "/auth/refresh",
      headers: { origin: "https://other.example.test" },
    });
    await app.inject({
      method: "POST",
      url: "/sync/push",
      headers: { origin, "content-type": "application/json" },
      payload: '{"private":',
    });
    for (let n = 0; n < 6; n++) {
      const result = await app.inject({ url: "/account/export" });
      expect(result.statusCode).toBe(n === 5 ? 429 : 401);
      expect(result.headers["x-request-id"]).toBeDefined();
    }
    events.flush();
    expect(events.denialCounts()).toEqual({
      invalid: 1,
      forbidden: 1,
      unauthorized: 5,
      rateLimited: 1,
      conflict: 0,
    });
    expect(lines).toEqual([]);
  } finally {
    await app.close();
    await pool.end();
  }
});

it.skipIf(!process.env.TEST_DATABASE_URL)(
  "links asynchronous mail failures to the accepted request without disclosing account existence",
  () =>
    withTestDb(async (pool) => {
      await migrate(pool);
      const { events, lines } = capture();
      let rejectDelivery!: (error: Error) => void;
      const delivery = new Promise<void>((_resolve, reject) => {
        rejectDelivery = reject;
      });
      const app = createServer(() => Promise.resolve(), {
        pool,
        origin,
        events,
        send: () => delivery,
      });
      try {
        const request = {
          method: "POST",
          url: "/auth/register",
          headers,
          payload: { email: "athlete@example.test", language: "en" },
        } as const;
        const accepted = await app.inject(request);
        const duplicate = await app.inject(request);
        for (const result of [accepted, duplicate]) {
          expect(result.statusCode).toBe(202);
          expect(result.json<unknown>()).toEqual({ status: "accepted" });
          expect(result.headers["x-request-id"]).toBeDefined();
        }
        expect(lines).toEqual([]);
        rejectDelivery(
          Object.assign(Error("athlete@example.test"), { code: "EAUTH" }),
        );
        await Promise.resolve();
        expect(lines).toHaveLength(1);
        expect(JSON.parse(lines[0] ?? "")).toMatchObject({
          event: "mail.delivery.failed",
          code: "MAIL_AUTH_FAILED",
          requestId: accepted.headers["x-request-id"],
        });
        expect(lines[0]).not.toContain("athlete");
      } finally {
        events.flush();
        await app.close();
      }
    }),
);
