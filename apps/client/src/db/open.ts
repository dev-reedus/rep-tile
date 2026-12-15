import { createContext, type DbContext } from "./context.ts";
import { createDriver, type RawConnection } from "./driver.ts";
import { migrate } from "./migrations.ts";

/** Opens the local database: migrates it and registers this device once. */
export async function openDatabase(
  conn: RawConnection,
  opts: { now?: () => string; newId?: () => string } = {},
): Promise<DbContext> {
  const ctx = createContext(createDriver(conn), opts);
  await migrate(ctx.db);
  await ctx.db.run(
    "INSERT INTO device (id, created_at) SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM device)",
    [ctx.newId(), ctx.now()],
  );
  return ctx;
}
