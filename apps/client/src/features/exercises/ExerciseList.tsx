import type { Exercise } from "@reptile/shared";
import { Link } from "@tanstack/react-router";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { Language } from "../../i18n/language.ts";
import { exerciseDisplayName } from "./names.ts";

type Props = {
  exercises: readonly Exercise[];
  lang: Language;
  /** Rows become toggle buttons when given. */
  onSelect?: (exercise: Exercise) => void;
  selectedIds?: readonly string[];
  /** Accessible name of the list. */
  label?: string;
};

/** Exercise rows: display name and muscles. Selectable in the picker; in the tab each opens its progress. */
export function ExerciseList({
  exercises,
  lang,
  onSelect,
  selectedIds = [],
  label,
}: Props) {
  const { t } = useTranslation();
  const idPrefix = useId();
  return (
    <ul aria-label={label} className="divide-y divide-border">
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
                className="flex min-h-11 items-center gap-3 px-4 py-2"
              >
                <span className="min-w-0 flex-1">{body}</span>
              </Link>
            </li>
          );
        }
        const on = selectedIds.includes(e.id);
        return (
          <li key={e.id}>
            <button
              type="button"
              aria-pressed={on}
              aria-label={name}
              aria-describedby={`${idPrefix}-${e.id}`}
              onClick={() => {
                onSelect(e);
              }}
              className={`flex min-h-11 w-full items-center gap-3 px-4 py-2 text-left ${on ? "bg-accent/15" : ""}`}
            >
              <span className="flex-1">{body}</span>
              {on && (
                <span className="text-accent" aria-hidden="true">
                  ✓
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
