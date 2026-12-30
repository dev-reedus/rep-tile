import { withTestDb } from "./testDb.ts";
import { expect, it } from "vitest";
import { migrate } from "./migrate.ts";

it.skipIf(!process.env.TEST_DATABASE_URL)(
  "serializes simultaneous migrations, enforces email uniqueness and rejects schema drift",
  () =>
    withTestDb(async (pool) => {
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
      await expect(migrate(pool)).rejects.toMatchObject({
        code: "MIGRATION_MISMATCH",
      });
    }),
);
