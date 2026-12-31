import { createOperations, listenForStatus } from "./operations.ts";
import { pruneSync } from "./syncStore.ts";
import { pruneExpired } from "./authStore.ts";
import { createMailer } from "./mail.ts";
import { Pool } from "pg";
import { parseConfig } from "./config.ts";
import { migrate, verifyRuntime } from "./migrate.ts";
import { createServer } from "./server.ts";
import { logEvent, type EventName } from "./events.ts";

let failure: EventName = "api.config.failed";
let close: (() => Promise<void>) | undefined;

try {
  const { serverName, host, port, databaseUrl, auth } = parseConfig(
    process.env,
  );
  failure = "api.startup.failed";
  const operations = createOperations();
  const maxConnections = 5;
  const pool = new Pool({
    connectionString: databaseUrl,
    max: maxConnections,
    connectionTimeoutMillis: 3000,
    statement_timeout: 10000,
    query_timeout: 12000,
  });
  pool.on("error", (error) => {
    logEvent("db.connection.lost", error);
  });

  close = () => pool.end();
  const checkDatabase = async () => {
    // Check the schema too if the database is replaced while the API runs.
    await pool.query("SELECT id FROM users LIMIT 0");
  };
  const server = createServer(
    checkDatabase,
    auth
      ? {
          pool,
          origin: auth.origin,
          clientAddress: auth.clientAddress,
          passkeyOrigin: auth.passkeyOrigin,
          androidOrigins: auth.androidOrigins,
          registration: auth.registration,
          send: createMailer(auth.mail),
        }
      : undefined,
    serverName,
  );
  server.addHook("onResponse", async (request, reply) => {
    if (request.routeOptions.url !== "/health") {
      operations.response(
        reply.statusCode,
        reply.elapsedTime,
        request.routeOptions.url,
      );
    }
  });
  let listener: ReturnType<typeof listenForStatus> | undefined;
  server.addHook("onClose", async () => {
    listener?.close();
    await pool.end();
  });
  close = () => server.close();

  failure = "db.migration.failed";
  if (process.argv.includes("--verify-schema")) {
    await verifyRuntime(pool);
  } else {
    await migrate(pool);
  }
  logEvent("db.migration.completed");
  failure = "db.cleanup.failed";
  await operations.runCleanup(async () => {
    await pruneExpired(pool);
    await pruneSync(pool);
  });
  failure = "api.startup.failed";
  await server.listen({ host, port });
  if (process.argv.includes("--operations")) {
    listener = listenForStatus(() =>
      operations.report(pool, maxConnections, checkDatabase),
    );
    listener.on("error", (error) => {
      logEvent("api.status.failed", error);
    });
  }
  logEvent("api.started");

  const cleanup = setInterval(() => {
    void operations
      .runCleanup(async () => {
        await Promise.all([pruneExpired(pool), pruneSync(pool)]);
      })
      .catch((error: unknown) => {
        logEvent("db.cleanup.failed", error);
      });
  }, 3600000);
  cleanup.unref();

  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    clearInterval(cleanup);
    try {
      await server.close();
      logEvent.flush();
      logEvent("api.stopped");
    } catch (error) {
      logEvent.flush();
      logEvent("api.shutdown.failed", error);
      process.exitCode = 1;
    }
  };
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => {
      void shutdown();
    });
  }
} catch (error) {
  logEvent(failure, error);
  logEvent.flush();
  process.exitCode = 1;
  try {
    await close?.();
  } catch (cause) {
    logEvent("api.shutdown.failed", cause);
  }
}
