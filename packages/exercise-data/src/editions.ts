import legacy from "./generated/catalog.json" with { type: "json" };
import movekit from "./generated/movekit.json" with { type: "json" };
import type { CatalogExercise } from "./types.ts";
import variants from "./variants.json" with { type: "json" };
export { CATALOG_VERSION } from "./version.ts";

export type Clips = Record<string, NonNullable<CatalogExercise["media"]>>;

// Only Vite's official build supplies this object. Node (including the API)
// and all ordinary builds use the community edition.
declare const __MOVEKIT_CLIPS__: Clips | undefined;
const clips =
  typeof __MOVEKIT_CLIPS__ === "undefined" ? undefined : __MOVEKIT_CLIPS__;
export const OFFICIAL = clips !== undefined;

const legacyById = new Map<string, CatalogExercise>(
  legacy.map((e) => [e.id, e]),
);
const legacyBySlug = new Map<string, CatalogExercise>(
  legacy.map((e) => [e.slug, e]),
);
const currentNames = new Map(
  Object.values(movekit).map((e) => [e.id, e.names]),
);
const variantSlugs = new Map<string, string>(Object.entries(variants));

// The exact Gym visual clip, or the nearest similar one, labelled as such.
function publicClip(slug: string, id: string): CatalogExercise["media"] {
  const own = legacyById.get(id)?.media;
  if (own) return own;
  const target = variantSlugs.get(slug);
  if (target === undefined) return undefined;
  const source = legacyBySlug.get(target);
  if (!source?.media) throw Error("Missing variation clip: " + target);
  return {
    ...source.media,
    variantOf: currentNames.get(source.id) ?? source.names,
  };
}

// Only presentation varies. variants.json is reviewed by eye: never infer a
// media match from a name or slug.
export function buildCatalog(media?: Clips): CatalogExercise[] {
  return Object.entries(movekit)
    .map(([slug, exercise]) => {
      const clip = media ? media[slug] : publicClip(slug, exercise.id);
      if (media && !clip) throw Error("Missing MoveKit clip: " + slug);
      return clip ? { ...exercise, media: clip } : exercise;
    })
    .sort((a, b) => a.names.en.localeCompare(b.names.en, "en"));
}

export const CATALOG: readonly CatalogExercise[] = buildCatalog(clips);

// Keep the database and exported seed rows independent of the installed
// media provider. Preserve existing Gym visual keys on matching exercises.
export function imageKey(id: string): string | null {
  return legacyById.get(id)?.media?.mediaId ?? null;
}

// A workout synced from an older app may reference a retired built-in.
const seeds = new Map<string, CatalogExercise>();
for (const exercise of legacy) {
  const copy = { ...exercise };
  delete copy.media;
  seeds.set(copy.id, copy);
}
for (const exercise of CATALOG) seeds.set(exercise.id, exercise);
export const SEEDS_BY_ID: ReadonlyMap<string, CatalogExercise> = seeds;
