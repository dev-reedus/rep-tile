import { mediaStore, useRelease } from "../../sync/media.ts";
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
  const release = useRelease();
  const key = `${id}:${lang}:${release?.version ?? ""}`;
  const library = SEEDS_BY_ID.has(id);
  useEffect(() => {
    if (!library) return;
    let live = true;
    const bundled = () => loadInstructions(lang);
    const job =
      release && release.clips[canonicalId(id)]
        ? mediaStore
            .guidance(release, lang)
            .then((data) => data.instructions, bundled)
        : bundled();
    job.then(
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
  }, [id, lang, key, library, release]);
  return steps?.key === key ? steps.steps : undefined;
}
