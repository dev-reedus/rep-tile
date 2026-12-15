import {
  exerciseKindOf,
  type Exercise,
  type SetType,
  type WorkoutSet,
} from "@reptile/shared";
import { useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Menu, type MenuEntry } from "../../components/Popup.tsx";
import { isLanguage } from "../../i18n/language.ts";
import { exerciseDisplayName } from "../exercises/names.ts";
import { formatLastLine, setLabels } from "./setLabels.ts";
import { SetRow, type Queue } from "./SetRow.tsx";
import type { LoggedExercise } from "./useWorkoutDetail.ts";

export type SetDoneEvent = {
  exercise: Exercise;
  /** Display name in the current language. */
  exerciseName: string;
  setId: string;
  setType: SetType;
  done: boolean;
};

export function ExerciseCard({
  item,
  queue,
  onAddSet,
  onDeleteSet,
  onRemove,
  extraMenu = [],
  handle,
  onSetDone,
}: {
  item: LoggedExercise;
  queue: Queue;
  onAddSet: () => void;
  onDeleteSet: (set: WorkoutSet) => void;
  onRemove: () => void;
  /** More "⋮" entries (move up/down). */
  extraMenu?: readonly MenuEntry[];
  /** Drag handle from SortableExercises. */
  handle?: ReactNode;
  /** A set of this exercise was ticked or unticked (live workout only). */
  onSetDone?: (event: SetDoneEvent) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = isLanguage(i18n.language) ? i18n.language : "en";
  const name = exerciseDisplayName(item.exercise, lang);
  const kind = exerciseKindOf(item.exercise.equipment);
  const labels = setLabels(item.sets);
  const [menu, setMenu] = useState(false);
  const addSetRef = useRef<HTMLButtonElement>(null);

  return (
    <article
      aria-label={name}
      className="rounded-2xl border border-border bg-bg/40 p-1.5"
    >
      <header className="flex items-start gap-1">
        {handle}
        <div className="min-w-0 flex-1 py-2">
          <h3 className="font-semibold">{name}</h3>
          {item.previous.length > 0 && (
            <p className="text-sm text-muted">
              {t("log.last", {
                sets: formatLastLine(
                  item.previous,
                  item.unit,
                  kind,
                  i18n.language,
                ),
              })}
            </p>
          )}
        </div>
        <button
          type="button"
          aria-label={t("log.options", { name })}
          onClick={() => {
            setMenu(true);
          }}
          className="flex h-11 w-11 items-center justify-center rounded-lg text-xl text-muted"
        >
          <span aria-hidden="true">⋮</span>
        </button>
      </header>
      <div className="flex flex-col gap-1">
        {item.sets.map((set, i) => (
          <SetRow
            key={set.id}
            set={set}
            label={labels[i] ?? ""}
            kind={kind}
            queue={queue}
            pr={item.prSetIds.has(set.id)}
            {...(onSetDone === undefined
              ? {}
              : {
                  onDoneChange: (done: boolean, setType: SetType) => {
                    onSetDone({
                      exercise: item.exercise,
                      exerciseName: name,
                      setId: set.id,
                      setType,
                      done,
                    });
                  },
                })}
            onDelete={(deleted) => {
              onDeleteSet(deleted);
              // The row (and its menu button) goes away: keep focus in the card.
              addSetRef.current?.focus();
            }}
          />
        ))}
      </div>
      <button
        ref={addSetRef}
        type="button"
        aria-label={t("log.addSet")}
        onClick={onAddSet}
        className="mt-1 min-h-11 w-full rounded-xl text-accent"
      >
        {t("log.addSetShort")}
      </button>
      {menu && (
        <Menu
          label={t("log.options", { name })}
          onClose={() => {
            setMenu(false);
          }}
          entries={[
            ...extraMenu,
            {
              kind: "item",
              label: t("log.removeExercise"),
              danger: true,
              onSelect: onRemove,
            },
          ]}
        />
      )}
    </article>
  );
}
