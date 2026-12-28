import { canonicalId } from "@reptile/exercise-data";
import { SEEDS_BY_ID, loadInstructions } from "@reptile/exercise-data";
import { useEffect, useState } from "react";
import type { Language } from "../../i18n/language.ts";

/** A library exercise's steps in `lang`, once loaded; undefined for custom ones or while loading. */
export function useInstructions(
  id: string,
  lang: Language,
): readonly string[] | undefined {
  const [steps, setSteps] = useState<{
    key: string;
    steps: readonly string[] | undefined;
  }>();
  const key = `${id}:${lang}`;
  const library = SEEDS_BY_ID.has(id);
  useEffect(() => {
    if (!library) return;
    let live = true;
    loadInstructions(lang).then(
      (all) => {
        if (live) setSteps({ key, steps: all[canonicalId(id)] });
      },
      () => {
        // Offline before the chunk was cached: no steps; reopening retries.
      },
    );
    return () => {
      live = false;
    };
  }, [id, lang, key, library]);
  return steps?.key === key ? steps.steps : undefined;
}
