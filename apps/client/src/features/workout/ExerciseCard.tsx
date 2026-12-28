import { exerciseKindFor, setMode } from "../exercises/tracking.ts";
import { isAssisted, isCarry, timedMode } from "@reptile/exercise-data";
import {
  type Exercise,
  type SetType,
  type GroupRound,
  type GroupLabel,
  type WeightUnit,
  type WorkoutSet,
} from "@reptile/shared";
import { useNavigate } from "@tanstack/react-router";
import { useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Menu, type MenuEntry } from "../../components/Popup.tsx";
import { isLanguage } from "../../i18n/language.ts";
import { HowToSheet } from "../exercises/HowToSheet.tsx";
import { exerciseDisplayName } from "../exercises/names.ts";
import { setExerciseRest } from "../rest/actions.ts";
import { RestPicker } from "../rest/RestPicker.tsx";
import { useRest } from "../rest/RestProvider.tsx";
import { formatRest } from "../rest/restTimer.ts";
import { PlatesPanel } from "../plates/PlatesPanel.tsx";
import { NoteField } from "./NoteField.tsx";
import { updateExerciseNote } from "./notes.ts";
import { formatLastLine, setLabels } from "./setLabels.ts";
import { GroupBadge } from "./GroupSheet.tsx";
import { SetRow, type Queue } from "./SetRow.tsx";
import { cardUnit, type LoggedExercise } from "./useWorkoutDetail.ts";

export type SetDoneEvent = {
  exercise: Exercise;
  /** Display name in the current language. */
  exerciseName: string;
  setId: string;
  setType: SetType;
  done: boolean;
  round: GroupRound | null;
};

export function ExerciseCard({
  item,
  queue,
  onAddSet,
  onDeleteSet,
  onRemove,
  onUnit,
  extraMenu = [],
  groupLabel,
  handle,
  onSetDone,
}: {
  item: LoggedExercise;
  groupLabel?: GroupLabel | undefined;
  queue: Queue;
  onAddSet: () => void;
  onDeleteSet: (set: WorkoutSet) => void;
  onRemove: () => void;
  /** "Weight in kg / lb": converts this card's sets. */
  onUnit: (unit: WeightUnit) => void;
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
  const kind = exerciseKindFor(item.exercise);
  const mode = timedMode(item.exercise.id);
  const assisted = isAssisted(item.exercise.id);
  const carry = isCarry(item.exercise.id);
  const labels = setLabels(item.sets);
  const [menu, setMenu] = useState(false);
  const [restOpen, setRestOpen] = useState(false);
  const [howTo, setHowTo] = useState(false);
  const [platesOpen, setPlatesOpen] = useState(false);
  const rest = useRest();
  const navigate = useNavigate();
  const restSec = item.exercise.default_rest_sec;
  const addSetRef = useRef<HTMLButtonElement>(null);
  // "Add note" shows the field before anything is saved.
  const [adding, setAdding] = useState(false);
  const note = item.workoutExercise.notes;
  const weId = item.workoutExercise.id;

  return (
    <article
      aria-label={name}
      className="rounded-[1.25rem] border border-border bg-bg/50 p-1.5"
    >
      <header className="flex items-start gap-1">
        {handle}
        <div className="min-w-0 flex-1 py-2">
          <GroupBadge label={groupLabel} />
          <h3 className="font-bold break-words hyphens-auto">{name}</h3>
          {item.previous.length > 0 && (
            <p className="text-sm text-muted">
              {t("log.last", {
                sets: formatLastLine(
                  item.previous,
                  cardUnit(item),
                  kind,
                  i18n.language,
                ),
              })}
            </p>
          )}
        </div>
        {item.exercise.equipment === "barbell" && (
          <button
            type="button"
            aria-label={t("plates.panel.button", { name })}
            onClick={() => {
              // Open once any value typed just before (saved on blur) has
              // landed, so the panel never shows the old weight first.
              queue(() => {
                setPlatesOpen(true);
                return Promise.resolve();
              });
            }}
            className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg px-2.5 text-muted"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <line x1="2" y1="12" x2="22" y2="12" />
              <rect x="6" y="5" width="3" height="14" rx="1" />
              <rect x="15" y="5" width="3" height="14" rx="1" />
            </svg>
            <span aria-hidden="true" className="hidden text-sm sm:inline">
              {t("plates.panel.title")}
            </span>
          </button>
        )}
        <button
          type="button"
          aria-label={t("log.options", { name })}
          onClick={() => {
            setMenu(true);
          }}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-xl text-muted"
        >
          <span aria-hidden="true">⋮</span>
        </button>
      </header>
      {(note !== null || adding) && (
        <div className="px-1 pb-1">
          <NoteField
            label={t("log.noteFor", { name })}
            initial={note ?? ""}
            autoFocus={adding && note === null}
            onSave={(text) => {
              queue((ctx) => updateExerciseNote(ctx, weId, text));
            }}
            // Open while focused, so a cleared note's field stays until
            // you leave it.
            onFocus={() => {
              setAdding(true);
            }}
            onEmptyBlur={() => {
              setAdding(false);
            }}
          />
        </div>
      )}
      <div className="flex flex-col gap-1">
        {assisted && (
          <p className="text-sm text-muted">{t("log.assistanceHint")}</p>
        )}
        {item.sets.map((set, i) => (
          <SetRow
            key={set.id}
            set={set}
            mode={setMode(item.exercise.id, set)}
            assisted={assisted}
            carry={carry}
            label={labels[i] ?? ""}
            kind={kind}
            queue={queue}
            pr={item.prSetIds.has(set.id)}
            {...(onSetDone === undefined
              ? {}
              : {
                  onDoneChange: (
                    done: boolean,
                    setType: SetType,
                    round: GroupRound | null,
                  ) => {
                    onSetDone({
                      exercise: item.exercise,
                      exerciseName: name,
                      setId: set.id,
                      setType,
                      done,
                      round,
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
        className="action mt-1 w-full rounded-xl bg-raised text-accent"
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
            ...(note === null && !adding
              ? [
                  {
                    kind: "item" as const,
                    label: t("log.addNote"),
                    onSelect: () => {
                      setAdding(true);
                    },
                  },
                ]
              : []),
            {
              kind: "item",
              label: t("rest.menu", {
                time: restSec === 0 ? t("rest.off") : formatRest(restSec),
              }),
              onSelect: () => {
                setRestOpen(true);
              },
            },
            // A card's unit lives in its sets: none, nothing to switch.
            ...((!mode || carry) && item.sets.length > 0
              ? (["kg", "lb"] as const).map((unit) => ({
                  kind: "radio" as const,
                  label: t(unit === "kg" ? "log.unitKg" : "log.unitLb"),
                  checked: cardUnit(item) === unit,
                  onSelect: () => {
                    onUnit(unit);
                  },
                }))
              : []),
            {
              kind: "item" as const,
              label: t("howTo.menu"),
              onSelect: () => {
                setHowTo(true);
              },
            },
            {
              kind: "item" as const,
              label: t("progress.progress"),
              onSelect: () => {
                // Leaving the workout's URL state closes the surface, like
                // minimizing; Back restores it.
                void navigate({
                  to: "/exercises/$exerciseId",
                  params: { exerciseId: item.exercise.id },
                  search: { workout: undefined },
                });
              },
            },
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
      {platesOpen && (
        <PlatesPanel
          item={item}
          queue={queue}
          onClose={() => {
            setPlatesOpen(false);
          }}
        />
      )}
      {howTo && (
        <HowToSheet
          exercise={item.exercise}
          lang={lang}
          onClose={() => {
            setHowTo(false);
          }}
        />
      )}
      {restOpen && (
        <RestPicker
          exerciseName={name}
          value={restSec}
          onClose={() => {
            setRestOpen(false);
          }}
          onSave={(sec) => {
            const id = item.exercise.id;
            queue((ctx) => setExerciseRest(ctx, id, sec));
            rest.remember(sec);
          }}
        />
      )}
    </article>
  );
}
