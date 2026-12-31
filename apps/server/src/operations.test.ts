import { expect, test, vi } from "vitest";
import { createOperations } from "./operations.ts";

const pool = { totalCount: 3, idleCount: 2, waitingCount: 0 };
const ok = async () => {};

test("shows empty samples on startup and resets counters per process", async () => {
  const ops = createOperations();
  ops.response(500, 101);
  const fresh = await createOperations().report(pool, 5, ok);
  expect(fresh.ready).toBe(true);
  expect(fresh.summary).toContain("unknown (no completed run)");
  expect(fresh.summary).toContain("1/5 in use, 0 waiting");
  expect(fresh.summary).toMatch(/Total\s+0\n/);
  expect(fresh.summary.match(/no samples/g)).toHaveLength(3);
});

test("counts errors, throttling and exact latency boundaries without resetting on reads", async () => {
  const ops = createOperations();
  ops.response(200, 99.99);
  ops.response(429, 100);
  ops.response(500, 500);
  ops.response(503, 500.01);
  for (let i = 0; i < 2; i++) {
    const { summary } = await ops.report(pool, 5, ok);
    expect(summary).toMatch(/Total\s+4\n/);
    expect(summary).toMatch(/Server errors\s+2 /);
    expect(summary).toMatch(/Rate limited\s+1 /);
    expect(summary).toMatch(/<100 ms\s+1 \(25.0%\)/);
    expect(summary).toMatch(/100–500 ms\s+2 \(50.0%\)/);
    expect(summary).toMatch(/>500 ms\s+1 \(25.0%\)/);
  }
});

test("preserves pre-probe saturation and reports failures without exception text", async () => {
  const ops = createOperations();
  const busy = { totalCount: 5, idleCount: 0, waitingCount: 2 };
  const fail = () => Promise.reject(new Error("private marker"));
  await expect(ops.runCleanup(fail)).rejects.toThrow("private marker");
  const failed = await ops.report(busy, 5, async () => {
    busy.waitingCount++;
    await fail();
  });
  expect(failed.ready).toBe(false);
  expect(failed.summary).toContain("5/5 in use, 2 waiting");
  expect(failed.summary).toContain("failed at ");
  expect(failed.summary).not.toContain("private marker");
  await ops.runCleanup(ok);
  expect((await ops.report(pool, 5, ok)).summary).toContain("successful at ");
});

test("database details use monotonic cleanup age and expose no error text", async () => {
  const uptime = vi.spyOn(process, "uptime").mockReturnValue(120);
  try {
    const ops = createOperations();
    expect((await ops.report(pool, 5, ok)).database).toContain(
      "Cleanup age      unknown",
    );
    await ops.runCleanup(ok);
    uptime.mockReturnValue(3781);
    const report = await ops.report(pool, 5, ok);
    expect(report.database).toContain("1/5 in use, 2 idle, 0 waiting");
    expect(report.database).toContain("0d 1h 1m 1s");
    await expect(
      ops.runCleanup(() => Promise.reject(new Error("private marker"))),
    ).rejects.toThrow();
    const failed = await ops.report(pool, 5, ok);
    expect(failed.database).toContain("failed at");
    expect(failed.database).toContain("0d 0h 0m 0s");
    expect(failed.database).not.toContain("private marker");
  } finally {
    uptime.mockRestore();
  }
});

test("alert counters isolate sync 5xx and consecutive cleanup failures", async () => {
  const uptime = vi.spyOn(process, "uptime").mockReturnValue(0);
  try {
    const ops = createOperations();
    ops.response(500, 1, "/sync/push");
    ops.response(503, 1, "/sync/pull");
    ops.response(429, 1, "/sync/pull");
    ops.response(500, 1, "/account");
    for (let i = 0; i < 2; i++) {
      await expect(
        ops.runCleanup(() => Promise.reject(new Error("private"))),
      ).rejects.toThrow();
    }
    const metrics = async () => (await ops.report(pool, 5, ok)).alerts;
    uptime.mockReturnValue(899);
    expect(await metrics()).toEqual({
      ready: true,
      syncFailures: 2,
      cleanupFailures: 2,
    });
    uptime.mockReturnValue(900);
    await ops.runCleanup(ok);
    expect(await metrics()).toEqual({
      ready: true,
      syncFailures: 0,
      cleanupFailures: 0,
    });
  } finally {
    uptime.mockRestore();
  }
});
