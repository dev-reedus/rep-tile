import { spawnSync } from "node:child_process";
import { once } from "node:events";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import manifest from "../package.json" with { type: "json" };
import { createEventWriter } from "./events.ts";

function capture() {
  const lines: string[] = [];
  const output = new Writable({
    decodeStrings: false,
    write(line: string, _encoding, done) {
      lines.push(line);
      done();
    },
  });
  return { write: createEventWriter(output), lines };
}

it("writes one versioned JSON line per event with no caller-supplied fields", () => {
  const { write, lines } = capture();
  write("api.started");
  write(
    "db.migration.failed",
    Object.assign(new Error("secret"), {
      code: "28P01",
      detail: "SQL and user data",
    }),
  );
  expect(lines).toHaveLength(2);
  const base = {
    schema: 1,
    time: expect.stringMatching(
      /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/,
    ) as unknown,
    version: manifest.version,
  };
  expect(
    lines.map((line) => {
      expect(line.split("\n")).toHaveLength(2);
      expect(line.endsWith("\n")).toBe(true);
      return JSON.parse(line) as unknown;
    }),
  ).toEqual([
    { ...base, level: "info", event: "api.started" },
    {
      ...base,
      level: "error",
      event: "db.migration.failed",
      code: "DB_AUTH_FAILED",
    },
  ]);
});

it("classifies SMTP socket failures without logging the relay or credentials", () => {
  const { write, lines } = capture();
  const error = Object.assign(new Error("private relay"), {
    code: "ESOCKET",
    address: "private host",
    cause: { password: "private credential" },
  });
  write("mail.delivery.failed", error);
  write("db.connection.lost", error);
  write.flush();
  expect(lines[0]).toContain('"code":"MAIL_SOCKET_FAILED"');
  expect(lines[1]).toContain('"code":"UNKNOWN"');
  expect(lines.join("")).not.toContain("private");
});

it("discards unknown event names, arbitrary codes and nested sensitive data", () => {
  const { write, lines } = capture();
  const sensitive = "athlete@example.test\nBearer secret\nworkout notes";
  const error = Object.assign(
    new Error(sensitive, { cause: { password: sensitive } }),
    {
      code: sensitive,
      name: sensitive,
      toJSON: () => sensitive,
    },
  );
  // @ts-expect-error Runtime callers must also respect the event allowlist.
  write("constructor", error);
  write("mail.delivery.failed", error);
  write("account.request.failed", sensitive);
  write(
    "db.cleanup.failed",
    Object.defineProperty({}, "code", {
      get() {
        throw new Error(sensitive);
      },
    }),
  );
  expect(lines).toHaveLength(3);
  for (const line of lines) {
    expect(line).not.toMatch(/athlete|secret|workout/);
    expect(JSON.parse(line)).toMatchObject({ code: "UNKNOWN" });
  }
});

describe("error windows", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("summarizes repeats even after traffic stops, then releases the window", () => {
    vi.useFakeTimers();
    const { write, lines } = capture();
    expect(vi.getTimerCount()).toBe(0);
    for (let i = 0; i < 10_000; i++) {
      write("account.request.failed", { code: "private-" + String(i) });
    }
    expect(lines).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(59_999);
    expect(lines).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[1] ?? "")).toMatchObject({
      event: "account.request.failed",
      code: "UNKNOWN",
      repeated: 9999,
    });
    expect(lines.join("")).not.toContain("private-");
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(600_000);
    expect(lines).toHaveLength(2);
    write("account.request.failed");
    expect(lines).toHaveLength(3);
    vi.advanceTimersByTime(60_000);
    expect(lines).toHaveLength(3);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("separates event names and codes and flushes once at shutdown", () => {
    vi.useFakeTimers();
    const { write, lines } = capture();
    write("db.connection.lost", { code: "ETIMEDOUT" });
    write("db.connection.lost", { code: "ECONNRESET" });
    write("mail.delivery.failed", { code: "ETIMEDOUT" });
    write("db.connection.lost", { code: "ETIMEDOUT" });
    expect(lines).toHaveLength(3);
    write.flush();
    write.flush();
    expect(vi.getTimerCount()).toBe(0);
    expect(lines).toHaveLength(4);
    expect(JSON.parse(lines[3] ?? "")).toMatchObject({
      event: "db.connection.lost",
      code: "TIMEOUT",
      repeated: 1,
    });
  });

  it("limits distinct groups while keeping lifecycle events visible", () => {
    vi.useFakeTimers();
    const { write, lines } = capture();
    for (const code of [
      "28P01",
      "53300",
      "57014",
      "42501",
      "ECONNRESET",
      "ECONNREFUSED",
      "ETIMEDOUT",
      "UNKNOWN",
      "EADDRINUSE",
    ]) {
      write("account.request.failed", { code });
      write("account.request.failed", { code });
    }
    expect(lines).toHaveLength(8);
    write("api.shutdown.failed");
    expect(lines[8]).toContain("api.shutdown.failed");
    vi.advanceTimersByTime(60_000);
    expect(lines).toHaveLength(18);
    expect(JSON.parse(lines.at(-1) ?? "")).toMatchObject({
      event: "log.throttled",
      level: "warn",
      suppressed: 2,
    });
    write("account.request.failed", { code: "EADDRINUSE" });
    expect(lines.at(-1)).toContain("ADDRESS_IN_USE");
    write.flush();
    expect(lines).toHaveLength(19);
  });

  it("clears pending summaries when the destination fails", () => {
    vi.useFakeTimers();
    const output = new Writable({
      write(_chunk, _encoding, done) {
        done();
      },
    });
    const write = createEventWriter(output);
    write("mail.delivery.failed");
    write("mail.delivery.failed");
    output.emit("error", Error("closed"));
    expect(vi.getTimerCount()).toBe(0);
    write("mail.delivery.failed");
    expect(vi.getTimerCount()).toBe(0);
  });
});

it("drops events under backpressure and resumes on drain", async () => {
  const output = new Writable({
    highWaterMark: 1,
    write(_chunk, _encoding, done) {
      setImmediate(done);
    },
  });
  const write = createEventWriter(output);
  write("api.started");
  const size = output.writableLength;
  expect(size).toBeGreaterThan(0);
  write("db.connection.lost");
  expect(output.writableLength).toBe(size);
  await once(output, "drain");
  write("api.stopped");
  expect(output.writableLength).toBeGreaterThan(0);
  await once(output, "drain");
});

it("contains both thrown and asynchronous stream failures", async () => {
  const broken = new Writable({
    write() {
      throw Error("sink failed");
    },
  });
  expect(() => {
    createEventWriter(broken)("api.started");
  }).not.toThrow();
  const output = new Writable({
    write(_chunk, _encoding, done) {
      setImmediate(done, Error("pipe closed"));
    },
  });
  const write = createEventWriter(output);
  write("api.started");
  await once(output, "error");
  expect(() => {
    write("api.stopped");
  }).not.toThrow();
});

it("exits with a safe event when server configuration is invalid", () => {
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(new URL("./main.ts", import.meta.url))],
    {
      env: { DATABASE_URL: "bad-password@invalid host" },
      encoding: "utf8",
      timeout: 10000,
    },
  );
  expect(result.status).toBe(1);
  expect(result.stderr).not.toContain("bad-password");
  expect(result.stdout).not.toContain("bad-password");
  expect(JSON.parse(result.stdout)).toMatchObject({
    event: "api.config.failed",
    code: "INVALID_CONFIG",
  });
});

it("omits untrusted correlation metadata and keeps fixed totals separate from log windows", () => {
  const { write, lines } = capture();
  write("sync.push.failed", Error("private"), "private-id", NaN);
  write.countDenial(409);
  write.countDenial(200);
  write.flush();
  expect(lines).toHaveLength(1);
  const event: unknown = JSON.parse(lines[0] ?? "");
  expect(event).not.toHaveProperty("requestId");
  expect(event).not.toHaveProperty("durationMs");
  const totals = write.denialCounts();
  expect(totals.conflict).toBe(1);
  totals.conflict = 0;
  expect(write.denialCounts().conflict).toBe(1);
});
