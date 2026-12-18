import type { Pool, PoolClient } from "pg";
export async function transaction<T>(
  pool: Pool,
  run: (tx: PoolClient) => Promise<T>,
) {
  const tx = await pool.connect();
  try {
    await tx.query("BEGIN");
    const result = await run(tx);
    await tx.query("COMMIT");
    return result;
  } catch (error) {
    await tx.query("ROLLBACK");
    throw error;
  } finally {
    tx.release();
  }
}
