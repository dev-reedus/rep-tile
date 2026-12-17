import { randomUUID } from "node:crypto";
import { Pool } from "pg";

// Tests own only their isolated schema in an explicit test database.
export async function withTestDb(run: (pool: Pool) => Promise<void>) {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw Error("Missing test database");
  const schema = "test_" + randomUUID().replaceAll("-", "");
  const pool = new Pool({
    connectionString: url,
    options: "-c search_path=" + schema,
  });
  try {
    await pool.query("CREATE SCHEMA " + schema);
    try {
      await run(pool);
    } finally {
      await pool.query("DROP SCHEMA " + schema + " CASCADE");
    }
  } finally {
    await pool.end();
  }
}
