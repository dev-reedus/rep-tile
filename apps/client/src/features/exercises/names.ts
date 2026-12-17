import { CATALOG_BY_ID } from "@reptile/exercise-data";
import type { Exercise } from "@reptile/shared";
import type { Language } from "../../i18n/language.ts";

/** Library exercises show their bundled name in the UI language; custom ones their stored name. */
export function exerciseDisplayName(
  exercise: Pick<Exercise, "id" | "name">,
  lang: Language,
): string {
  return CATALOG_BY_ID.get(exercise.id)?.names[lang] ?? exercise.name;
}
