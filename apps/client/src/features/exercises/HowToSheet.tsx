import { useRelease } from "../../sync/media.ts";
import { CommonMistakes } from "./CommonMistakes.tsx";
import {
  SEEDS_BY_ID,
  canonicalId,
  CATALOG_BY_ID,
  OFFICIAL,
} from "@reptile/exercise-data";
import type { Exercise } from "@reptile/shared";
import { useTranslation } from "react-i18next";
import { ExerciseAnimation } from "../../components/ExerciseMedia.tsx";
import { MuscleChips } from "../../components/MuscleChips.tsx";
import { MuscleMap } from "../../components/MuscleMap.tsx";
import { Popup } from "../../components/Popup.tsx";
import type { Language } from "../../i18n/language.ts";
import { exerciseDisplayName } from "./names.ts";
import { useInstructions } from "./useInstructions.ts";

/**
 * How to do an exercise: the animation and numbered steps (library
 * exercises only; steps load on demand), then the muscle map. On larger
 * screens the steps sit beside the animation and map.
 */
export function HowToSheet({
  exercise,
  lang,
  onClose,
}: {
  exercise: Pick<
    Exercise,
    "id" | "name" | "primary_muscles" | "secondary_muscles"
  >;
  lang: Language;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const name = exerciseDisplayName(exercise, lang);
  const release = useRelease();
  const steps = useInstructions(exercise.id, lang);
  // A custom exercise has only a map: nothing to fill a wide sheet with.
  const library = SEEDS_BY_ID.has(exercise.id);
  return (
    <Popup label={name} onClose={onClose} size={library ? "wide" : "compact"}>
      <div
        className={`flex flex-col gap-3 p-2 ${library ? "md:grid md:grid-cols-2 md:grid-rows-[auto_auto_1fr_auto] md:gap-x-8 md:gap-y-5" : ""}`}
      >
        {/* Focus starts here: on a short phone, focusing Close would open the
            sheet scrolled to the bottom. */}
        <h2
          data-autofocus
          tabIndex={-1}
          className="text-lg font-semibold break-words outline-none md:col-span-2 md:text-2xl"
        >
          {name}
        </h2>
        <ExerciseAnimation exercise={exercise} name={name} large />
        {steps !== undefined && steps.length > 0 && (
          <div className="space-y-4 md:col-start-2 md:row-span-2 md:row-start-2 md:text-lg">
            <ol
              aria-label={t("howTo.cues")}
              className="flex list-decimal flex-col gap-1 pl-6 md:gap-3"
            >
              {steps.map((step, i) => (
                // A fixed list: the index is a stable key.
                <li key={i}>{step}</li>
              ))}
            </ol>
            {(OFFICIAL || release) &&
              CATALOG_BY_ID.has(canonicalId(exercise.id)) && (
                <CommonMistakes
                  key={exercise.id + lang + (release?.version ?? "")}
                  id={canonicalId(exercise.id)}
                  lang={lang}
                />
              )}
          </div>
        )}
        <div className="flex flex-col items-center gap-3">
          <MuscleMap
            primary={exercise.primary_muscles}
            secondary={exercise.secondary_muscles}
            on="surface"
            className="mx-auto w-[200px] max-w-full md:w-[260px]"
          />
          <MuscleChips exercise={exercise} className="justify-center" />
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 w-full rounded-xl bg-bg font-medium md:col-span-2 md:row-start-4"
        >
          {t("howTo.close")}
        </button>
      </div>
    </Popup>
  );
}
