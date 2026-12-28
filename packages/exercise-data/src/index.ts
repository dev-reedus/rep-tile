import { CATALOG, imageKey, SEEDS_BY_ID } from "./editions.ts";
import { cachedLoader } from "./loader.ts";
import type { CatalogExercise, TrackingType } from "./types.ts";

export type { CatalogExercise, Delt, TrackingType } from "./types.ts";
export { ATTRIBUTION } from "./attribution.ts";
export {
  exerciseFamily,
  canonicalId,
  historyIds,
  historicalAliases,
  isWeakDemo,
  isCarry,
  CATALOG,
  CATALOG_VERSION,
  OFFICIAL,
  SEEDS_BY_ID,
} from "./editions.ts";

export const CATALOG_BY_ID: ReadonlyMap<string, CatalogExercise> = new Map(
  CATALOG.map((e) => [e.id, e]),
);
export const CATALOG_BY_SLUG: ReadonlyMap<string, CatalogExercise> = new Map(
  CATALOG.map((e) => [e.slug, e]),
);

export function isAssisted(id: string) {
  return CATALOG_BY_ID.get(id)?.tracking === "assisted_reps";
}
export function timedMode(id: string) {
  const tracking = SEEDS_BY_ID.get(id)?.tracking;
  return tracking === "duration" || tracking === "distance_duration"
    ? tracking
    : null;
}
const supported: ReadonlySet<TrackingType> = new Set([
  "weight_reps",
  "bodyweight_reps",
  "assisted_reps",
  "duration",
  "distance_duration",
]);
export function isLoggable(tracking: TrackingType): boolean {
  return supported.has(tracking);
}

export type Instructions = Readonly<Record<string, readonly string[]>>;

/**
 * Step-by-step instructions by exercise id, loaded on first use (a separate
 * chunk per language). A failed load (offline before the chunk was cached)
 * is retried on the next call.
 */
export const loadInstructions: (lang: "en" | "it") => Promise<Instructions> =
  cachedLoader((lang) =>
    (lang === "it"
      ? import("./generated/instructions.it.json", { with: { type: "json" } })
      : import("./generated/instructions.en.json", { with: { type: "json" } })
    ).then((m) => m.default),
  );

export function libraryRow(
  e: CatalogExercise,
  now: string,
): import("@reptile/shared").Exercise {
  return {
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
    image_key: imageKey(e.id),
    source: "seed",
    bar_weight_value: null,
    bar_weight_unit: null,
  };
}
