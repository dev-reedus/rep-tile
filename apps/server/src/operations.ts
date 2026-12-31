import { createServer } from "node:net";
import type { Pool } from "pg";
import manifest from "../package.json" with { type: "json" };

// Linux abstract socket, scoped to the API container's network namespace.
export const operationsSocket = "\0reptile-operations";

function duration(seconds: number) {
  return [
    String(Math.floor(seconds / 86400)) + "d",
    String(Math.floor(seconds / 3600) % 24) + "h",
    String(Math.floor(seconds / 60) % 60) + "m",
    String(seconds % 60) + "s",
  ].join(" ");
}

export function createOperations() {
  let total = 0,
    errors = 0,
    rateLimited = 0;
  let fast = 0,
    medium = 0,
    slow = 0;
  let cleanup = "unknown (no completed run)";
  let cleanupFailures = 0;
  // Bounded one-minute buckets, independent of log suppression.
  const syncErrors = Array.from({ length: 15 }, () => ({
    minute: -1,
    count: 0,
  }));
  let completedAt: number | undefined;

  return {
    response(status: number, ms: number, route?: string) {
      if (status >= 500 && (route === "/sync/push" || route === "/sync/pull")) {
        const minute = Math.floor(process.uptime() / 60);
        const index = minute % syncErrors.length;
        const bucket = syncErrors[index];
        if (bucket?.minute === minute) bucket.count++;
        else syncErrors[index] = { minute, count: 1 };
      }
      total++;
      if (status >= 500) errors++;
      if (status === 429) rateLimited++;
      if (ms < 100) fast++;
      else if (ms <= 500) medium++;
      else slow++;
    },
    async runCleanup(run: () => Promise<void>) {
      try {
        await run();
        cleanupFailures = 0;
        cleanup = "successful";
      } catch (error) {
        cleanupFailures++;
        cleanup = "failed";
        throw error;
      } finally {
        completedAt = process.uptime();
        cleanup += " at " + new Date().toISOString();
      }
    },
    async report(
      pool: Pick<Pool, "totalCount" | "idleCount" | "waitingCount">,
      max: number,
      checkDatabase: () => Promise<void>,
    ) {
      // Sample before the probe so it doesn't count itself as a busy client.
      const idle = pool.idleCount;
      const busy = pool.totalCount - idle;
      const waiting = pool.waitingCount;
      let ready = true;
      try {
        await checkDatabase();
      } catch {
        ready = false;
      }
      const uptime = Math.floor(process.uptime());
      const bucket = (count: number) =>
        total
          ? `${String(count)} (${((100 * count) / total).toFixed(1)}%)`
          : "0 (no samples)";
      const summary = [
        "RepTile — Operations summary",
        `Version          ${manifest.version}`,
        `Uptime           ${duration(uptime)}`,
        `API readiness    ${ready ? "ready" : "unavailable"}`,
        `Database schema  ${ready ? "reachable" : "unavailable"}`,
        `DB pool          ${String(busy)}/${String(max)} in use, ${String(waiting)} waiting`,
        `Last cleanup     ${cleanup}`,
        "",
        "Responses since API start (excludes /health)",
        `Total            ${String(total)}`,
        `Server errors    ${String(errors)} (5xx)`,
        `Rate limited     ${String(rateLimited)} (429)`,
        "",
        "Response time",
        `<100 ms          ${bucket(fast)}`,
        `100–500 ms       ${bucket(medium)}`,
        `>500 ms          ${bucket(slow)}`,
      ].join("\n");
      const age =
        completedAt === undefined
          ? "unknown"
          : duration(Math.floor(process.uptime() - completedAt));
      const database = [
        `API pool         ${String(busy)}/${String(max)} in use, ${String(idle)} idle, ${String(waiting)} waiting`,
        `Last cleanup     ${cleanup}`,
        `Cleanup age      ${age}`,
      ].join("\n");
      const minute = Math.floor(process.uptime() / 60);
      const syncFailures = syncErrors.reduce(
        (sum, bucket) =>
          sum + (minute - bucket.minute < syncErrors.length ? bucket.count : 0),
        0,
      );
      return {
        ready,
        summary,
        database,
        alerts: { ready, syncFailures, cleanupFailures },
      };
    },
  };
}

export function listenForStatus(
  report: () => Promise<{ ready: boolean; summary: string; database: string }>,
) {
  const listener = createServer((socket) => {
    socket.on("error", () => socket.destroy());
    socket.setTimeout(18000, () => socket.destroy());
    void report().then(
      (result) => socket.end(JSON.stringify(result)),
      () => socket.destroy(),
    );
  });
  listener.maxConnections = 2;
  listener.listen(operationsSocket);
  return listener;
}
