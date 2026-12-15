import type { DbContext } from "../db/context.ts";
import type { RawConnection } from "../db/driver.ts";
import { NewerSchemaError } from "../db/errors.ts";
import { openDatabase } from "../db/open.ts";

export type BootState =
  | { status: "opening" }
  | { status: "ready"; ctx: DbContext; storagePersisted: boolean }
  | { status: "locked" }
  | { status: "error"; error: unknown; newerSchema: boolean };

export type BootDeps = {
  lock: () => Promise<boolean>;
  connect: () => Promise<RawConnection>;
  persist: () => Promise<boolean>;
};

/** Takes the tab lock, opens and migrates the DB, and asks for durable storage. */
export async function boot(deps: BootDeps): Promise<BootState> {
  try {
    if (!(await deps.lock())) return { status: "locked" };
    const ctx = await openDatabase(await deps.connect());
    const storagePersisted = await deps.persist();
    return { status: "ready", ctx, storagePersisted };
  } catch (error) {
    return {
      status: "error",
      error,
      newerSchema: error instanceof NewerSchemaError,
    };
  }
}
