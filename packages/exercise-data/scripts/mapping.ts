// Pure rules that turn a Gym visual dataset record into a catalog entry.
// Every rule can be overridden per record in curation/exercises.json.
import { createHash } from "node:crypto";
import type { Equipment, Muscle } from "@reptile/shared";
import type { CatalogExercise, Delt, TrackingType } from "../src/types.ts";

/** Fixed forever: catalog ids are uuidv5(NAMESPACE, "gymvisual:" + media_id). */
export const NAMESPACE = "6f1c2d7e-3b4a-5c8d-9e0f-a1b2c3d4e5f6";

/** A dataset record, with instruction_steps already parsed. */
export type Source = {
  id: string;
  name: string;
  category: string;
  equipment: string;
  target: string;
  secondary_muscles: string[];
  media_id: string;
  instruction_steps: { en: string[]; it: string[] };
};

export type CurationEntry = {
  en: string;
  it: string;
  slug?: string;
  mergeInto?: string;
  primary?: Muscle[];
  secondary?: Muscle[];
  delt?: Delt;
  equipment?: Equipment;
  tracking?: TrackingType;
  /** Default rest in seconds, overriding the rule. */
  rest?: number;
  aliases?: { en: string[]; it: string[] };
};
export type Curation = Record<string, CurationEntry>;

export type CatalogEntryDraft = Omit<CatalogExercise, "media"> & {
  media: { provider: "gymvisual"; mediaId: string };
  steps: { en: string[]; it: string[] };
};

const EQUIPMENT: Record<string, Equipment> = {
  barbell: "barbell",
  "ez barbell": "barbell",
  "olympic barbell": "barbell",
  "trap bar": "barbell",
  dumbbell: "dumbbell",
  cable: "cable",
  "leverage machine": "machine",
  "smith machine": "machine",
  "sled machine": "machine",
  "stationary bike": "machine",
  "elliptical machine": "machine",
  "stepmill machine": "machine",
  "skierg machine": "machine",
  "upper body ergometer": "machine",
  kettlebell: "kettlebell",
  "body weight": "bodyweight",
  weighted: "bodyweight",
  assisted: "bodyweight",
  band: "band",
  "resistance band": "band",
  "stability ball": "other",
  "medicine ball": "other",
  rope: "other",
  roller: "other",
  "wheel roller": "other",
  "bosu ball": "other",
  hammer: "other",
  tire: "other",
};

export function mapEquipment(raw: string): Equipment {
  const e = EQUIPMENT[raw];
  if (e === undefined) throw new Error(`Unknown equipment term: ${raw}`);
  return e;
}

const MUSCLES: Record<string, Muscle> = {
  "hip flexors": "hip_flexors",
  "serratus anterior": "serratus",

  pectorals: "chest",
  chest: "chest",
  "upper chest": "chest",
  biceps: "biceps",
  brachialis: "biceps",
  triceps: "triceps",
  forearms: "forearms",
  wrists: "forearms",
  "wrist flexors": "forearms",
  "wrist extensors": "forearms",
  "grip muscles": "forearms",
  hands: "forearms",
  traps: "traps",
  trapezius: "traps",
  "levator scapulae": "traps",
  "upper back": "upper_back",
  rhomboids: "upper_back",
  lats: "lats",
  "latissimus dorsi": "lats",
  back: "lats",
  spine: "lower_back",
  "lower back": "lower_back",
  abs: "abs",
  abdominals: "abs",
  core: "abs",
  "lower abs": "abs",
  obliques: "obliques",
  glutes: "glutes",
  quads: "quads",
  quadriceps: "quads",
  hamstrings: "hamstrings",
  adductors: "adductors",
  "inner thighs": "adductors",
  groin: "adductors",
  abductors: "abductors",
  calves: "calves",
  soleus: "calves",
};
const GENERIC_DELTS = new Set([
  "delts",
  "deltoids",
  "shoulders",
  "rear deltoids",
  "rotator cuff",
]);
// Preserve finer source terms alongside the region shown in RepTile.
const GROUPED: Record<string, Muscle> = {
  "ankle stabilizers": "calves",
  ankles: "calves",
  feet: "calves",
  shins: "calves",
  sternocleidomastoid: "traps",
};
const UNMAPPED = new Set(["cardiovascular system"]);

export class UndecidedDelt extends Error {
  override name = "UndecidedDelt";
}

/** Delt head from the exercise name, or undefined when the name doesn't say. */
function deltByName(name: string): Delt | undefined {
  if (/rear delt|reverse fly|face pull|rear lateral/.test(name))
    return "rear_delts";
  if (/lateral|side raise|upright row/.test(name)) return "side_delts";
  if (/press|front raise|arnold|military/.test(name)) return "front_delts";
  return undefined;
}

export function mapMuscles(
  src: Source,
  delt?: Delt,
): { primary: Muscle[]; secondary: Muscle[]; unmapped: string[] } {
  const unmapped: string[] = [];
  const one = (term: string, isTarget: boolean): Muscle | undefined => {
    if (term === "rear deltoids") return "rear_delts";
    if (GENERIC_DELTS.has(term)) {
      const head = (isTarget ? delt : undefined) ?? deltByName(src.name);
      if (head !== undefined) return head;
      if (isTarget)
        throw new UndecidedDelt(`${src.media_id} "${src.name}" needs a delt`);
      return "front_delts";
    }
    const m = MUSCLES[term];
    if (m !== undefined) return m;
    const group = GROUPED[term];
    if (group !== undefined || UNMAPPED.has(term)) {
      if (!unmapped.includes(term)) unmapped.push(term);
      return group;
    }
    throw new Error(`Unknown muscle term: ${term} (${src.media_id})`);
  };
  const target = one(src.target, true);
  const primary = target === undefined ? [] : [target];
  const secondary: Muscle[] = [];
  for (const term of src.secondary_muscles) {
    const m = one(term, false);
    if (m !== undefined && !primary.includes(m) && !secondary.includes(m))
      secondary.push(m);
  }
  return { primary, secondary, unmapped };
}

const DISTANCE =
  /\b(run|walk|walking|bike|elliptical|stepmill|treadmill|skierg|cross trainer)\b/;
const HOLD = /plank|l-sit|isometric|wall sit|\bhold\b/;

export function trackingFor(src: Source, equipment: Equipment): TrackingType {
  if (/stretch/.test(src.name)) return "duration";
  if (src.category === "cardio")
    return DISTANCE.test(src.name) ? "distance_duration" : "duration";
  if (HOLD.test(src.name)) return "duration";
  if (src.equipment === "assisted") return "assisted_reps";
  if (equipment === "bodyweight") return "bodyweight_reps";
  return "weight_reps";
}

const COMPOUND_NAME =
  /squat|deadlift|press|row|pull-up|pullup|chin-up|dip|lunge|clean|snatch|thrust/;
const ISOLATION_NAME = /extension|curl|fly|raise|kickback|crossover|pullover/;
const BIG: readonly Muscle[] = [
  "quads",
  "glutes",
  "hamstrings",
  "lats",
  "upper_back",
  "chest",
];

export function restFor(
  tracking: TrackingType,
  equipment: Equipment,
  name: string,
  primary: readonly Muscle[],
): number {
  if (tracking === "duration" || tracking === "distance_duration") return 60;
  if (COMPOUND_NAME.test(name)) return 150;
  if (
    (equipment === "barbell" || equipment === "machine") &&
    primary.some((m) => BIG.includes(m)) &&
    !ISOLATION_NAME.test(name)
  )
    return 150;
  return 90;
}

export function slugify(en: string): string {
  return en
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** RFC 4122 name-based UUID (SHA-1). */
export function uuidv5(namespace: string, name: string): string {
  const ns = Buffer.from(namespace.replace(/-/g, ""), "hex");
  const hash = createHash("sha1")
    .update(ns)
    .update(Buffer.from(name, "utf8"))
    .digest();
  const b = hash.subarray(0, 16);
  b[6] = ((b[6] ?? 0) & 0x0f) | 0x50;
  b[8] = ((b[8] ?? 0) & 0x3f) | 0x80;
  const h = b.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function buildCatalog(
  sources: readonly Source[],
  curation: Curation,
): { exercises: CatalogEntryDraft[]; merged: string[] } {
  const ids = new Set(sources.map((s) => s.media_id));
  for (const s of sources)
    if (curation[s.media_id] === undefined)
      throw new Error(`No curation entry for ${s.media_id} "${s.name}"`);
  for (const key of Object.keys(curation))
    if (!ids.has(key)) throw new Error(`Curation entry ${key} not in dataset`);

  const merged: string[] = [];
  const exercises: CatalogEntryDraft[] = [];
  const slugs = new Map<string, string>();
  for (const s of sources) {
    const c = curation[s.media_id] as CurationEntry;
    if (c.mergeInto !== undefined) {
      const target = curation[c.mergeInto];
      if (target === undefined || target.mergeInto !== undefined)
        throw new Error(
          `${s.media_id} merges into ${c.mergeInto}, which is missing or merged`,
        );
      merged.push(s.media_id);
      continue;
    }
    const equipment = c.equipment ?? mapEquipment(s.equipment);
    const mapped = mapMuscles(s, c.delt);
    const primary = c.primary ?? mapped.primary;
    const secondary = (c.secondary ?? mapped.secondary).filter(
      (m) => !primary.includes(m),
    );
    const tracking = c.tracking ?? trackingFor(s, equipment);
    const slug = c.slug ?? slugify(c.en);
    const clash = slugs.get(slug);
    if (clash !== undefined)
      throw new Error(`Slug ${slug} used by ${clash} and ${s.media_id}`);
    slugs.set(slug, s.media_id);
    exercises.push({
      id: uuidv5(NAMESPACE, "gymvisual:" + s.media_id),
      slug,
      names: { en: c.en, it: c.it },
      aliases: c.aliases ?? { en: [], it: [] },
      equipment,
      primary,
      secondary,
      unmappedMuscles: mapped.unmapped,
      tracking,
      defaultRestSec: c.rest ?? restFor(tracking, equipment, s.name, primary),
      media: { provider: "gymvisual", mediaId: s.media_id },
      steps: s.instruction_steps,
    });
  }
  exercises.sort(
    (a, b) =>
      a.names.en.localeCompare(b.names.en, "en") ||
      (a.media.mediaId < b.media.mediaId ? -1 : 1),
  );
  return { exercises, merged };
}
