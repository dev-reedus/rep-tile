import { canonicalId } from "@reptile/exercise-data";
import { SEEDS_BY_ID } from "@reptile/exercise-data";
import type { Exercise } from "@reptile/shared";
import type { Language } from "../../i18n/language.ts";

/** Library exercises show their bundled name in the UI language; custom ones their stored name. */
export function exerciseDisplayName(
  exercise: Pick<Exercise, "id" | "name">,
  lang: Language,
): string {
  return (
    SEEDS_BY_ID.get(canonicalId(exercise.id))?.names[lang] ?? exercise.name
  );
}
