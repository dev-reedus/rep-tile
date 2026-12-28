import familyData from "./families.json" with { type: "json" };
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

// Only equivalent movements share records. A similar demo is never evidence
// of equivalence. Keep persisted IDs intact for sync and lossless exports.
const equivalents = {
  "dumbbell-incline-curl": "dumbbell-incline-curl",
  "dumbbell-shoulder-press": "dumbbell-seated-overhead-press",
  "dumbbell-seated-curl": "seated-dumbbell-curl",
  "barbell-lying-close-grip-press": "barbell-close-grip-bench-press",
  "barbell-lying-triceps-extension": "barbell-skullcrusher",
  "dumbbell-standing-biceps-curl": "dumbbell-curl",
  "dumbbell-straight-leg-deadlift": "dumbbell-stiff-leg-deadlift",
  "dumbbell-lying-hammer-press": "neutral-grip-dumbbell-bench-press",
  "barbell-standing-reverse-grip-curl": "reverse-grip-barbell-curl",
  "barbell-standing-wide-grip-biceps-curl": "wide-grip-barbell-curl",
} as const;
function masterId(slug: string) {
  const entry = movekit[slug];
  if (!entry) throw Error("Unknown exercise " + slug);
  return entry.id;
}
// Curated discovery links only. Family membership never changes logging IDs.
type Family = { en: string; it: string; ids: readonly string[] };
const families = new Map<string, Family>();
for (const { en, it, slugs } of familyData) {
  const family = { en, it, ids: slugs.map(masterId) };
  for (const id of family.ids) {
    if (families.has(id)) throw Error("Duplicate exercise family for " + id);
    families.set(id, family);
  }
}
export function exerciseFamily(id: string) {
  return families.get(canonicalId(id));
}

const aliases = new Map<string, string>();
const groups = new Map<string, string[]>();
for (const [slug, target] of Object.entries(equivalents)) {
  const old = legacyBySlug.get(slug);
  if (!old || currentNames.has(old.id))
    throw Error("Invalid retired exercise " + slug);
  const id = masterId(target);
  aliases.set(old.id, id);
  groups.set(id, [...(groups.get(id) ?? [id]), old.id]);
}
export const historicalAliases: ReadonlyMap<string, string> = aliases;
export function canonicalId(id: string) {
  return aliases.get(id) ?? id;
}
export function historyIds(id: string): readonly string[] {
  return groups.get(canonicalId(id)) ?? [id];
}

const carries = new Set([
  masterId("dumbbell-farmer-carry"),
  masterId("dumbbell-suitcase-carry"),
  masterId("kettlebell-farmers-carry"),
  masterId("kettlebell-suitcase-carry"),
  masterId("trap-bar-carry"),
]);
export function isCarry(id: string) {
  return carries.has(canonicalId(id));
}

// These community clips demonstrate a different movement. Never autoplay
// them or present their stills as the requested exercise.
const weakVariants = new Set(
  [
    "ankle-eversion",
    "backstroke-swim",
    "band-d2-flexion",
    "band-internal-rotation-endurance-test",
    "banded-ankle-dorsiflexion-mobilization",
    "barbell-spinal-jefferson-curl",
    "bird-dog",
    "bodyweight-spinal-jefferson-curl",
    "breaststroke-swim",
    "butterfly-swim",
    "cat-camel",
    "dumbbell-spinal-jefferson-curl",
    "freestyle-swim",
    "hand-plank",
    "heel-and-toe-walks",
    "hip-circles",
    "kettlebell-spinal-jefferson-curl",
    "knee-to-wall-ankle-dorsiflexion-test",
    "neck-curl",
    "neck-extension",
    "plyometric-push-up-test",
    "quadruped-thoracic-rotation",
    "romanian-deadlift-hamstring-sweeps",
    "rowing-intervals",
    "rowing-machine-steady-state",
    "rowing-sprint",
    "seated-chin-tuck-neck-retraction",
    "seated-hip-rotation-range-test",
    "sled-pull",
    "sled-push",
    "supine-overhead-shoulder-flexion-test",
    "suspension-high-plank",
    "swim-kick-drill",
    "swim-pull-drill",
    "swim-sprint-intervals",
    "thomas-test-hip-extension",
    "timed-side-hop-test",
    "versaclimber",
    "wall-ball",
  ].map(masterId),
);
export function isWeakDemo(id: string) {
  return !OFFICIAL && weakVariants.has(canonicalId(id));
}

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
