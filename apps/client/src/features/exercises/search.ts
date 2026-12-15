import { SEED_BY_ID } from "@reptile/exercise-data";
import type { Equipment, Exercise, Muscle } from "@reptile/shared";
import type { Language } from "../../i18n/language.ts";
import { exerciseDisplayName } from "./names.ts";

export type ExerciseFilter = {
  query: string;
  muscle: Muscle | null;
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

function searchText(e: Exercise): string {
  const seed = SEED_BY_ID.get(e.id);
  const parts = [e.name, ...e.aliases];
  if (seed !== undefined) {
    parts.push(
      seed.names.en,
      seed.names.it,
      ...seed.aliases.en,
      ...seed.aliases.it,
    );
  }
  return normalizeForSearch(parts.join(" | "));
}

/** Search both languages and aliases; filter by muscle (primary or secondary) and equipment; sort by display name. */
export function filterExercises(
  list: readonly Exercise[],
  filter: ExerciseFilter,
  lang: Language,
): Exercise[] {
  const q = normalizeForSearch(filter.query);
  const collator = new Intl.Collator(lang, { sensitivity: "base" });
  return list
    .filter(
      (e) =>
        (filter.equipment === null || e.equipment === filter.equipment) &&
        (filter.muscle === null ||
          e.primary_muscles.includes(filter.muscle) ||
          e.secondary_muscles.includes(filter.muscle)) &&
        (q === "" || searchText(e).includes(q)),
    )
    .map((e) => ({ e, name: exerciseDisplayName(e, lang) }))
    .sort((a, b) => collator.compare(a.name, b.name))
    .map(({ e }) => e);
}
