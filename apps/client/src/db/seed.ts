import type { SeedExercise } from "@reptile/exercise-data";
import { encodeRow, normalizeTimestamps } from "./codec.ts";
import type { DbContext } from "./context.ts";
import { TABLES } from "./tables.ts";

/**
 * Inserts library exercises the DB doesn't have yet (deleted rows count as
 * present, so a deleted one stays deleted). Never touches existing rows.
 * Not recorded in the outbox: every device ships the same library.
 */
export async function seedExercises(
  ctx: DbContext,
  seed: readonly SeedExercise[],
): Promise<number> {
  const spec = TABLES.exercises;
  const now = ctx.now();
  return ctx.db.transaction(async (tx) => {
    const existing = new Set(
      (await tx.all<{ id: string }>("SELECT id FROM exercises")).map(
        (r) => r.id,
      ),
    );
    let inserted = 0;
    for (const e of seed) {
      if (existing.has(e.id)) continue;
      const row = spec.schema.parse(
        normalizeTimestamps(spec, {
          id: e.id,
          created_at: now,
          updated_at: now,
          deleted_at: null,
          user_id: null,
          name: e.names.en,
          aliases: [...e.aliases.en, e.names.it, ...e.aliases.it],
          equipment: e.equipment,
          primary_muscles: e.primary,
          secondary_muscles: e.secondary,
          is_custom: false,
          default_rest_sec: e.defaultRestSec,
          unit_override: null,
          image_key: null,
          source: "seed",
          bar_weight_value: null,
          bar_weight_unit: null,
        }),
      ) as Record<string, unknown>;
      await tx.run(
        `INSERT INTO exercises (${spec.columns.join(", ")}) VALUES (${spec.columns.map(() => "?").join(", ")})`,
        encodeRow(spec, row),
      );
      inserted++;
    }
    return inserted;
  });
}
