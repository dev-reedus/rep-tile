import catalog from "./generated/catalog.json" with { type: "json" };
import type { CatalogExercise, TrackingType } from "./types.ts";

export type { CatalogExercise, Delt, TrackingType } from "./types.ts";
export { ATTRIBUTION } from "./attribution.ts";
export { CATALOG_VERSION } from "./version.ts";

/** The bundled exercise library, sorted by English name. */
export const CATALOG: readonly CatalogExercise[] = catalog;
export const CATALOG_BY_ID: ReadonlyMap<string, CatalogExercise> = new Map(
  CATALOG.map((e) => [e.id, e]),
);
export const CATALOG_BY_SLUG: ReadonlyMap<string, CatalogExercise> = new Map(
  CATALOG.map((e) => [e.slug, e]),
);

/** Exercises the app can log today (weight × reps style). Timed and distance ones stay hidden. */
export function isLoggable(tracking: TrackingType): boolean {
  return (
    tracking === "weight_reps" ||
    tracking === "bodyweight_reps" ||
    tracking === "assisted_reps"
  );
}

export type Instructions = Readonly<Record<string, readonly string[]>>;
const loaded = new Map<"en" | "it", Promise<Instructions>>();

/** Step-by-step instructions by exercise id, loaded on first use (a separate chunk). */
export function loadInstructions(lang: "en" | "it"): Promise<Instructions> {
  let p = loaded.get(lang);
  if (p === undefined) {
    p = (
      lang === "it"
        ? import("./generated/instructions.it.json", { with: { type: "json" } })
        : import("./generated/instructions.en.json", { with: { type: "json" } })
    ).then((m) => m.default);
    loaded.set(lang, p);
  }
  return p;
}
