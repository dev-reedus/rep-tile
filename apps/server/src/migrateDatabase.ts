import { Pool } from "pg";
import { logEvent } from "./events.ts";
import { migrate } from "./migrate.ts";

// Only the short-lived job gets the owner URL. Never start the HTTP server here.
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  options: "-c search_path=public",
  max: 1,
  connectionTimeoutMillis: 3000,
  statement_timeout: 10000,
  query_timeout: 12000,
});
try {
  if (!process.env.DATABASE_URL) throw new Error("Missing migration URL");
  const runtime = new URL(process.env.DATABASE_URL);
  const password = process.env.REPTILE_RUNTIME_PASSWORD;
  if (
    !password ||
    !/^[a-f0-9]{64}$/i.test(password) ||
    password === decodeURIComponent(runtime.password)
  ) {
    throw Object.assign(new Error("Invalid runtime password"), {
      code: "UNSAFE_RUNTIME",
    });
  }
  runtime.username = "reptile_runtime";
  runtime.password = password;
  await migrate(pool, runtime);
  logEvent("db.migration.completed");
} catch (error) {
  logEvent("db.migration.failed", error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
