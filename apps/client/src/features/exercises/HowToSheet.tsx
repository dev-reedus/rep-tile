import { howToFor } from "@reptile/exercise-data";
import type { Exercise } from "@reptile/shared";
import { useTranslation } from "react-i18next";
import { MuscleMap } from "../../components/MuscleMap.tsx";
import { Popup } from "../../components/Popup.tsx";
import type { Language } from "../../i18n/language.ts";
import { exerciseDisplayName } from "./names.ts";

/**
 * How to do an exercise: description and cues (library exercises only) and
 * the muscle map. Images join it once they are licensed (AGENT.md §7).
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
  const howTo = howToFor(exercise.id);
  return (
    <Popup label={name} onClose={onClose}>
      <div className="flex flex-col gap-3 p-2">
        <h2 className="text-lg font-semibold break-words">{name}</h2>
        {howTo !== undefined && (
          <>
            <p className="text-muted">{howTo.description[lang]}</p>
            <ol
              aria-label={t("howTo.cues")}
              className="flex list-decimal flex-col gap-1 pl-6"
            >
              {howTo.cues[lang].map((cue) => (
                <li key={cue}>{cue}</li>
              ))}
            </ol>
          </>
        )}
        <MuscleMap
          primary={exercise.primary_muscles}
          secondary={exercise.secondary_muscles}
          on="surface"
          className="mx-auto w-[200px] max-w-full"
        />
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 w-full rounded-xl bg-bg font-medium"
        >
          {t("howTo.close")}
        </button>
      </div>
    </Popup>
  );
}
