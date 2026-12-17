import { Pool } from "pg";
import { parseConfig } from "./config.ts";
import { migrate } from "./migrate.ts";
import { createServer } from "./server.ts";

const { host, port, databaseUrl } = parseConfig(process.env);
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
const server = createServer(async () => {
  // Check the schema too if the database is replaced while the API runs.
  await pool.query("SELECT id FROM users LIMIT 0");
});
server.addHook("onClose", () => pool.end());

try {
  await migrate(pool);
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
