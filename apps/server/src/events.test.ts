import { spawnSync } from "node:child_process";
import { once } from "node:events";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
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
