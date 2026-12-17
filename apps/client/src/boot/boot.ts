import type { DbContext } from "../db/context.ts";
import type { RawConnection } from "../db/driver.ts";
import { NewerSchemaError } from "../db/errors.ts";
import { openDatabase } from "../db/open.ts";
import { syncCatalog } from "../db/catalogSync.ts";
import type { CatalogExercise } from "@reptile/exercise-data";

export type BootState =
  | { status: "opening" }
  | {
      status: "ready";
      ctx: DbContext;
      storagePersisted: boolean;
      welcome: boolean;
    }
  | { status: "locked" }
  | { status: "error"; error: unknown; newerSchema: boolean };

export type BootDeps = {
  lock: () => Promise<boolean>;
  /** Resolves once a lock held elsewhere is free (web only), then holds it. */
  waitForLock?: () => Promise<void>;
  connect: () => Promise<RawConnection>;
  persist: () => Promise<boolean>;
  /** The bundled exercise library; defaults to @reptile/exercise-data. */
  catalog?: { exercises: readonly CatalogExercise[]; version: number };
};

/** Takes the tab lock, opens and migrates the DB, syncs the exercise library, asks for durable storage. */
export async function boot(deps: BootDeps): Promise<BootState> {
  try {
    if (!(await deps.lock())) return { status: "locked" };
    const ctx = await openDatabase(await deps.connect());
    await syncCatalog(ctx, deps.catalog?.exercises, deps.catalog?.version);
    const storagePersisted = await deps.persist();
    const [device] = await ctx.db.all(
      "SELECT welcome_complete FROM device LIMIT 1",
    );
    return {
      status: "ready",
      ctx,
      storagePersisted,
      welcome: device?.welcome_complete === 0,
    };
  } catch (error) {
    return {
      status: "error",
      error,
      newerSchema: error instanceof NewerSchemaError,
    };
  }
}
