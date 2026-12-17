// One-off helper: drafts curation/exercises.json from the dataset.
// node scripts/curation-skeleton.ts <dataset exercises.json> [italian.tsv]
// Cleans English names, detects merges, applies the old-seed twins and keeps
// any Italian names already written (in the existing file or the TSV).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Muscle } from "@reptile/shared";
import {
  slugify,
  type Curation,
  type CurationEntry,
  type Source,
} from "./mapping.ts";

type OldSeed = {
  slug: string;
  twin: string | null;
  names: { en: string; it: string };
  aliases: { en: string[]; it: string[] };
  primary: Muscle[];
  secondary: Muscle[];
  rest: number;
};

const ACRONYMS: Record<string, string> = {
  jm: "JM",
  ez: "EZ",
  "ez-bar": "EZ-bar",
  "sz-bar": "SZ-bar",
  "l-sit": "L-sit",
  "l-pull-up": "L-pull-up",
  "v-bar": "V-bar",
  "w-press": "W-press",
  "t-bar": "T-bar",
  "v-up": "V-up",
};
const TYPOS: [RegExp, string][] = [
  [/в°/g, "°"],
  [/\bsitted\b/g, "seated"],
  [/\bsquad stretch\b/g, "quad stretch"],
  [/\brevers\b/g, "reverse"],
  [/_shoulder\b/g, ""],
  [/\b(push|pull|sit) up\b/g, "$1-up"],
  [/\bside bent\b/g, "side bend"],
  [/\bkeens\b/g, "knees"],
  [/\bpeacher\b/g, "preacher"],
  [/\bdepresor\b/g, "depressor"],
  [/\bt bar\b/g, "t-bar"],
  [/\bez-barbell\b/g, "ez barbell"],
  [/ male$/g, ""],
];
const VARIANT = /\s*(\((male|female|back pov|side pov)\)|\bv\. ?\d+)\s*/g;

/** Base name: variant markers removed, typos fixed, still lowercase. */
export function baseName(raw: string): string {
  let s = raw.toLowerCase();
  for (const [re, to] of TYPOS) s = s.replace(re, to);
  return s.replace(VARIANT, " ").replace(/\s+/g, " ").replace(/ -$/, "").trim();
}

export function sentenceCase(base: string): string {
  const words = base
    .split(" ")
    .map((w) => ACRONYMS[w] ?? w)
    .join(" ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function main(): void {
  const [datasetPath, tsvPath] = process.argv.slice(2);
  if (datasetPath === undefined) throw new Error("dataset path required");
  const sources = JSON.parse(readFileSync(datasetPath, "utf8")) as Source[];
  const outUrl = new URL("../curation/exercises.json", import.meta.url);
  const previous: Curation = existsSync(outUrl)
    ? (JSON.parse(readFileSync(outUrl, "utf8")) as Curation)
    : {};
  // TSV columns: media_id, Italian name, optional English name fix.
  const italian = new Map<string, { it: string; en?: string }>();
  if (tsvPath !== undefined)
    for (const line of readFileSync(tsvPath, "utf8").split("\n")) {
      const [id, it, en] = line.split("\t");
      if (id && it)
        italian.set(
          id.trim(),
          en ? { it: it.trim(), en: en.trim() } : { it: it.trim() },
        );
    }
  const old = JSON.parse(
    readFileSync(new URL("./fixtures/old-seed.json", import.meta.url), "utf8"),
  ) as OldSeed[];
  const twinOf = new Map(
    old.flatMap((o) => (o.twin === null ? [] : [[o.twin, o] as const])),
  );

  // Group by base name; the twin, else an unsuffixed record, else the first, wins.
  const groups = new Map<string, Source[]>();
  for (const s of sources) {
    // Names that differ only by punctuation are the same exercise.
    const key = slugify(baseName(s.name));
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  const out: Curation = {};
  for (const members of groups.values()) {
    const base =
      members.find((m) => twinOf.has(m.media_id)) ??
      members.find((m) => baseName(m.name) === m.name.toLowerCase()) ??
      members[0];
    if (base === undefined) continue;
    for (const m of members) {
      const prev = previous[m.media_id];
      const twin = twinOf.get(m.media_id);
      const entry: CurationEntry = twin
        ? {
            en: twin.names.en,
            it: twin.names.it,
            slug: twin.slug,
            aliases: twin.aliases,
            // Hand-curated before the dataset; finer than its muscle data.
            primary: twin.primary,
            secondary: twin.secondary,
            rest: twin.rest,
          }
        : {
            en:
              italian.get(m.media_id)?.en ?? sentenceCase(baseName(base.name)),
            it: italian.get(m.media_id)?.it ?? prev?.it ?? "",
          };
      // Keep hand edits other than the name fields (twins own slug and aliases).
      const keep = twin
        ? (["delt", "equipment", "tracking"] as const)
        : ([
            "primary",
            "secondary",
            "delt",
            "equipment",
            "tracking",
            "rest",
            "aliases",
            "slug",
          ] as const);
      if (prev)
        for (const k of keep)
          if (prev[k] !== undefined) Object.assign(entry, { [k]: prev[k] });
      if (m !== base) entry.mergeInto = base.media_id;
      out[m.media_id] = entry;
    }
  }
  const sorted = Object.fromEntries(
    Object.entries(out).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  writeFileSync(outUrl, JSON.stringify(sorted, null, 2) + "\n");
  const kept = Object.values(sorted).filter((e) => e.mergeInto === undefined);
  console.log(
    `${String(Object.keys(sorted).length)} records, ${String(kept.length)} kept, ${String(kept.filter((e) => e.it === "").length)} need Italian`,
  );
}

if (import.meta.url === `file://${process.argv[1] ?? ""}`) main();
