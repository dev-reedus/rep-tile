import { SEEDS_BY_ID, historyIds } from "@reptile/exercise-data";
import type { Equipment, Exercise, Muscle } from "@reptile/shared";
import type { Language } from "../../i18n/language.ts";
import { exerciseDisplayName } from "./names.ts";

export type ExerciseFilter = {
  query: string;
  /** Works all of these; none means every exercise. */
  muscles: readonly Muscle[];
  equipment: Equipment | null;
};

/** Lowercase, no diacritics, single spaces: "Àlzate  Laterali" → "alzate laterali". */
export function normalizeForSearch(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// Normalized names and aliases in both languages, computed once per row
// contents (a renamed custom exercise gets a fresh entry).
const cache = new Map<string, { key: string; terms: readonly string[] }>();

export function searchTerms(e: Exercise): readonly string[] {
  const key = `${e.name}\u0000${e.aliases.join("\u0000")}`;
  const hit = cache.get(e.id);
  if (hit?.key === key) return hit.terms;

  const parts = [e.name, ...e.aliases];
  for (const id of historyIds(e.id)) {
    const lib = SEEDS_BY_ID.get(id);
    if (lib !== undefined)
      parts.push(
        lib.names.en,
        lib.names.it,
        ...lib.aliases.en,
        ...lib.aliases.it,
      );
  }
  const terms = [...new Set(parts.map(normalizeForSearch))];
  cache.set(e.id, { key, terms });
  return terms;
}

/** 0 exact, 1 prefix, 2 substring, null no match, over every name and alias. */
function rank(terms: readonly string[], q: string): number | null {
  let best: number | null = null;
  for (const t of terms) {
    const r = t === q ? 0 : t.startsWith(q) ? 1 : t.includes(q) ? 2 : null;
    if (r !== null && (best === null || r < best)) best = r;
    if (best === 0) break;
  }
  return best;
}

/**
 * Search both languages and aliases; filter by muscles (all of them, primary or secondary)
 * and equipment. With a query: exact matches, then prefixes, then the rest,
 * each by display name. Without: by display name.
 */
export function filterExercises(
  list: readonly Exercise[],
  filter: ExerciseFilter,
  lang: Language,
  compare?: (a: Exercise, b: Exercise) => number,
): Exercise[] {
  const q = normalizeForSearch(filter.query);
  const collator = new Intl.Collator(lang, { sensitivity: "base" });
  const hits: { e: Exercise; tier: number; name: string }[] = [];
  for (const e of list) {
    if (filter.equipment !== null && e.equipment !== filter.equipment) continue;
    if (
      !filter.muscles.every(
        (m) => e.primary_muscles.includes(m) || e.secondary_muscles.includes(m),
      )
    )
      continue;
    const tier = q === "" ? 0 : rank(searchTerms(e), q);
    if (tier === null) continue;
    hits.push({ e, tier, name: exerciseDisplayName(e, lang) });
  }
  return hits
    .sort(
      (a, b) =>
        a.tier - b.tier ||
        compare?.(a.e, b.e) ||
        collator.compare(a.name, b.name),
    )
    .map(({ e }) => e);
}
