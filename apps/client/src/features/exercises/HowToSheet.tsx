import type { Exercise } from "@reptile/shared";
import { useTranslation } from "react-i18next";
import { ExerciseAnimation } from "../../components/ExerciseMedia.tsx";
import { MuscleMap } from "../../components/MuscleMap.tsx";
import { Popup } from "../../components/Popup.tsx";
import type { Language } from "../../i18n/language.ts";
import { exerciseDisplayName } from "./names.ts";
import { useInstructions } from "./useInstructions.ts";

/**
 * How to do an exercise: the animation and numbered steps (library
 * exercises only; steps load on demand), then the muscle map.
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
  const steps = useInstructions(exercise.id, lang);
  return (
    <Popup label={name} onClose={onClose}>
      <div className="flex flex-col gap-3 p-2">
        {/* Focus starts here: on a short phone, focusing Close would open the
            sheet scrolled to the bottom. */}
        <h2
          data-autofocus
          tabIndex={-1}
          className="text-lg font-semibold break-words outline-none"
        >
          {name}
        </h2>
        <ExerciseAnimation exercise={exercise} name={name} />
        {steps !== undefined && steps.length > 0 && (
          <ol
            aria-label={t("howTo.cues")}
            className="flex list-decimal flex-col gap-1 pl-6"
          >
            {steps.map((step, i) => (
              // A fixed list: the index is a stable key.
              <li key={i}>{step}</li>
            ))}
          </ol>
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
