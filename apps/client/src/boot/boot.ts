import type { DbContext } from "../db/context.ts";
import type { RawConnection } from "../db/driver.ts";
import { NewerSchemaError } from "../db/errors.ts";
import { openDatabase } from "../db/open.ts";
import { seedExercises } from "../db/seed.ts";
import { SEED_EXERCISES, type SeedExercise } from "@reptile/exercise-data";

export type BootState =
  | { status: "opening" }
  | { status: "ready"; ctx: DbContext; storagePersisted: boolean }
  | { status: "locked" }
  | { status: "error"; error: unknown; newerSchema: boolean };

export type BootDeps = {
  lock: () => Promise<boolean>;
  /** Resolves once a lock held elsewhere is free (web only), then holds it. */
  waitForLock?: () => Promise<void>;
  connect: () => Promise<RawConnection>;
  persist: () => Promise<boolean>;
  /** The bundled exercise library; defaults to @reptile/exercise-data. */
  seed?: readonly SeedExercise[];
};

/** Takes the tab lock, opens and migrates the DB, seeds the library, asks for durable storage. */
export async function boot(deps: BootDeps): Promise<BootState> {
  try {
    if (!(await deps.lock())) return { status: "locked" };
    const ctx = await openDatabase(await deps.connect());
    await seedExercises(ctx, deps.seed ?? SEED_EXERCISES);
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
