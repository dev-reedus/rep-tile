import type { SeedExercise } from "@reptile/exercise-data";
import type { Language } from "../../i18n/language.ts";

/** One line of the Image credits sheet. */
export type Credit = {
  work: string;
  author: string;
  license: string;
  sourceUrl: string;
};

/**
 * Every bundled illustration and its credit: the muscle map shapes, then each
 * library exercise with images, in library order (AGENT.md §7).
 */
export function buildCredits(
  seeds: readonly SeedExercise[],
  lang: Language,
  mapWork: string,
): Credit[] {
  return [
    {
      work: mapWork,
      author: "GV79",
      license: "MIT",
      sourceUrl: "https://github.com/GV79/react-body-highlighter",
    },
    ...seeds.flatMap((s) =>
      s.image === undefined ? [] : [{ work: s.names[lang], ...s.image }],
    ),
  ];
}
