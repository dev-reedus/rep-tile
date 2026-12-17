import type { Exercise } from "@reptile/shared";
import { Link } from "@tanstack/react-router";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { ExerciseThumb } from "../../components/ExerciseMedia.tsx";
import { InfoIcon } from "../../components/icons.tsx";
import type { Language } from "../../i18n/language.ts";
import { exerciseDisplayName } from "./names.ts";

type Props = {
  exercises: readonly Exercise[];
  lang: Language;
  /** Rows become toggle buttons when given. */
  onSelect?: (exercise: Exercise) => void;
  /** With onSelect: an info button beside each row (the how-to). */
  onInfo?: (exercise: Exercise) => void;
  selectedIds?: readonly string[];
  /** Accessible name of the list. */
  label?: string;
};

/** Exercise rows: display name and muscles. Selectable in the picker; in the tab each opens its progress. */
export function ExerciseList({
  exercises,
  lang,
  onSelect,
  onInfo,
  selectedIds = [],
  label,
}: Props) {
  const { t } = useTranslation();
  const idPrefix = useId();
  return (
    <ul
      aria-label={label}
      className={
        onSelect
          ? "divide-y divide-border"
          : "divide-y divide-border @3xl/page:grid @3xl/page:grid-cols-2 @3xl/page:divide-y-0 @3xl/page:gap-3"
      }
    >
      {exercises.map((e) => {
        const name = exerciseDisplayName(e, lang);
        const muscles = e.primary_muscles
          .map((m) => t(`muscles.${m}`))
          .join(", ");
        const body = (
          <>
            <span className="block font-medium">{name}</span>
            <span
              id={`${idPrefix}-${e.id}`}
              className="block text-sm text-muted"
            >
              {muscles} · {t(`equipment.${e.equipment}`)}
            </span>
          </>
        );
        if (onSelect === undefined) {
          return (
            <li key={e.id}>
              <Link
                to="/exercises/$exerciseId"
                params={{ exerciseId: e.id }}
                className="flex min-h-11 items-center gap-3 px-4 py-2 @3xl/page:h-full @3xl/page:rounded-2xl @3xl/page:bg-surface @3xl/page:py-4 @3xl/page:hover:bg-accent/10"
              >
                <ExerciseThumb exercise={e} />
                <span className="min-w-0 flex-1">{body}</span>
              </Link>
            </li>
          );
        }
        const on = selectedIds.includes(e.id);
        return (
          <li key={e.id} className={`flex ${on ? "bg-accent/15" : ""}`}>
            <button
              type="button"
              aria-pressed={on}
              aria-label={name}
              aria-describedby={`${idPrefix}-${e.id}`}
              onClick={() => {
                onSelect(e);
              }}
              className="flex min-h-11 min-w-0 flex-1 items-center gap-3 px-4 py-2 text-left"
            >
              <ExerciseThumb exercise={e} />
              <span className="min-w-0 flex-1">{body}</span>
              {on && (
                <span className="text-accent" aria-hidden="true">
                  ✓
                </span>
              )}
            </button>
            {onInfo !== undefined && (
              <button
                type="button"
                aria-label={t("howTo.open", { name })}
                onClick={() => {
                  onInfo(e);
                }}
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center text-muted"
              >
                <InfoIcon className="h-5 w-5" />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
