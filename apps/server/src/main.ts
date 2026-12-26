import { pruneSync } from "./syncStore.ts";
import { pruneExpired } from "./authStore.ts";
import { createMailer } from "./mail.ts";
import { Pool } from "pg";
import { parseConfig } from "./config.ts";
import { migrate } from "./migrate.ts";
import { createServer } from "./server.ts";

const { serverName, host, port, databaseUrl, auth } = parseConfig(process.env);
const pool = new Pool({
  connectionString: databaseUrl,
  max: 5,
  connectionTimeoutMillis: 3000,
  statement_timeout: 10000,
  query_timeout: 12000,
});
pool.on("error", () => {
  console.error("Idle database connection lost");
});
const server = createServer(
  async () => {
    // Check the schema too if the database is replaced while the API runs.
    await pool.query("SELECT id FROM users LIMIT 0");
  },
  auth
    ? {
        pool,
        origin: auth.origin,
        passkeyOrigin: auth.passkeyOrigin,
        androidOrigins: auth.androidOrigins,
        registration: auth.registration,
        send: createMailer(auth.mail),
      }
    : undefined,
  serverName,
);
server.addHook("onClose", () => pool.end());

try {
  await migrate(pool);
  await pruneExpired(pool);
  await pruneSync(pool);
  const cleanup = setInterval(() => {
    void Promise.all([pruneExpired(pool), pruneSync(pool)]).catch(() => {
      console.error("Account cleanup failed");
    });
  }, 3600000);
  cleanup.unref();
  server.addHook("onClose", (_app, done) => {
    clearInterval(cleanup);
    done();
  });
  await server.listen({ host, port });
  console.log("RepTile API listening on port " + String(port));
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => {
      void server.close();
    });
  }
} catch (error) {
  console.error(
    "RepTile API startup failed",
    error instanceof Error ? error.name : "",
  );
  await server.close();
  process.exitCode = 1;
}
