import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { expect, it } from "vitest";
import { migrate } from "./migrate.ts";

// Only use a dedicated test database. Each run owns a fresh schema.
const url = process.env.TEST_DATABASE_URL;
it.skipIf(!url)(
  "serializes simultaneous migrations, enforces email uniqueness and rejects schema drift",
  async () => {
    const schema = "test_" + randomUUID().replaceAll("-", "");
    const pool = new Pool({
      connectionString: url,
      options: "-c search_path=" + schema,
    });
    try {
      await pool.query("CREATE SCHEMA " + schema);
      try {
        await Promise.all([migrate(pool), migrate(pool)]);
        await migrate(pool);
        const sql = "INSERT INTO users (email,password_hash) VALUES ($1,$2)";
        await pool.query(sql, ["User@example.test", "test-hash"]);
        await expect(
          pool.query(sql, ["user@example.test", "test-hash"]),
        ).rejects.toMatchObject({ code: "23505" });
        await pool.query(
          "UPDATE schema_migrations SET checksum = 'changed' WHERE version=1",
        );
        await expect(migrate(pool)).rejects.toThrow(/migration/i);
      } finally {
        await pool.query("DROP SCHEMA " + schema + " CASCADE");
      }
    } finally {
      await pool.end();
    }
  },
);
