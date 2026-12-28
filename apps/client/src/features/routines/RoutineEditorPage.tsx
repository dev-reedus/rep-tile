import { exerciseKindFor } from "../exercises/tracking.ts";
import { ProgressionSheet } from "./ProgressionSheet.tsx";
import { groupLabels } from "@reptile/shared";
import { GroupSheet, GroupBadge } from "../workout/GroupSheet.tsx";
import { saveGroup } from "../workout/groups.ts";
import { timedMode } from "@reptile/exercise-data";
import {
  Link,
  useNavigate,
  useParams,
  useSearch,
} from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { EmptyMessage, EmptyState } from "../../components/EmptyState.tsx";
import { Menu, Popup } from "../../components/Popup.tsx";
import { BackIcon } from "../../components/icons.tsx";
import { useDbAction, useDbQuery } from "../../db/react/hooks.ts";
import { useQueuedWrite } from "../../db/react/useQueuedWrite.ts";
import { isLanguage } from "../../i18n/language.ts";
import { usePageUndo } from "../../shell/PageUndo.tsx";
import { ExercisePicker } from "../exercises/ExercisePicker.tsx";
import { exerciseDisplayName } from "../exercises/names.ts";
import { SortableExercises } from "../workout/SortableExercises.tsx";
import { deviceTimeZone, startFromRoutine } from "../workout/startWorkout.ts";
import { useActiveWorkout } from "../workout/useActiveWorkout.ts";
import { useWorkoutNav } from "../workout/WorkoutNav.tsx";
import {
  addRoutineExercises,
  deleteRoutine,
  moveRoutineExercise,
  removeRoutineExercise,
  renameRoutine,
  saveProgression,
  REPS_MAX,
  REPS_MIN,
  restoreRoutine,
  restoreRoutineExercise,
  SETS_MAX,
  SETS_MIN,
  updateRoutineExercise,
} from "./actions.ts";
import { NameForm } from "./NameForm.tsx";
import { getRoutineDetail, type RoutineItem } from "./queries.ts";

const itemId = (i: RoutineItem) => i.row.id;

const stepClass =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-bg text-xl text-muted active:bg-border disabled:opacity-40";

/** [−] value [+] for a whole number in [min, max]. */
function Counter({
  label,
  value,
  min,
  max,
  decLabel,
  incLabel,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  decLabel: string;
  incLabel: string;
  onChange: (value: number) => void;
}) {
  // Taps count from what's on screen, so fast taps aren't lost while the
  // saved value is on its way back.
  const [draft, setDraft] = useState<number | null>(null);
  const [saved, setSaved] = useState(value);
  if (saved !== value) {
    setSaved(value);
    if (draft === value) setDraft(null);
  }
  const shown = draft ?? value;
  const step = (dir: 1 | -1) => {
    const next = Math.min(max, Math.max(min, shown + dir));
    if (next === shown) return;
    setDraft(next);
    onChange(next);
  };
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-wrap items-center gap-1"
    >
      <span className="text-sm text-muted" aria-hidden="true">
        {label}
      </span>
      <button
        type="button"
        aria-label={decLabel}
        disabled={shown <= min}
        className={stepClass}
        onClick={() => {
          step(-1);
        }}
      >
        <span aria-hidden="true">−</span>
      </button>
      <span className="min-w-7 text-center font-semibold tabular-nums">
        {shown}
      </span>
      <button
        type="button"
        aria-label={incLabel}
        disabled={shown >= max}
        className={stepClass}
        onClick={() => {
          step(1);
        }}
      >
        <span aria-hidden="true">+</span>
      </button>
    </div>
  );
}

/** Edit one routine: its exercises (sets × reps, order), name; start or delete it. */
export function RoutineEditorPage() {
  const plan = useSearch({
    from: "/workout/routines/$routineId",
    select: (s) => s.plan,
  });
  const { routineId } = useParams({ from: "/workout/routines/$routineId" });
  const { t, i18n } = useTranslation();
  const lang = isLanguage(i18n.language) ? i18n.language : "en";
  const detail = useDbQuery(
    (ctx) => getRoutineDetail(ctx, routineId),
    [routineId],
  );
  const active = useActiveWorkout();
  const queue = useQueuedWrite();
  const action = useDbAction();
  const offerUndo = usePageUndo();
  const nav = useWorkoutNav();
  const navigate = useNavigate();
  const [progressionId, setProgressionId] = useState<string | null>(null);
  const [grouping, setGrouping] = useState<string | null>(null);
  const [dialog, setDialog] = useState<
    "menu" | "rename" | "delete" | "picker" | null
  >(null);
  const close = () => {
    setDialog(null);
  };

  if (detail.loading || active.loading) return null;
  const data = detail.data ?? null;
  if (data === null) {
    return (
      <EmptyState
        pose="search"
        title={t("routines.notFound")}
        body={t("routines.notFoundBody")}
        action={
          <Link
            to="/workout"
            search={{ plan }}
            className="action action-primary items-center"
          >
            {t("nav.workout")}
          </Link>
        }
      />
    );
  }
  const { routine, items } = data;
  const progression = items.find((i) => i.row.id === progressionId);
  const labels = groupLabels(items.map((i) => i.row));
  const canStart = (active.data ?? null) === null;
  const nameOf = (i: RoutineItem) => exerciseDisplayName(i.exercise, lang);

  const renderItem = (item: RoutineItem, handle: ReactNode) => {
    const name = nameOf(item);
    const reps = item.row.target_reps_min;
    const eligible =
      !timedMode(item.exercise.id) &&
      exerciseKindFor(item.exercise) === "weighted";
    const step = eligible ? item.row.progression_step : null;
    return (
      <article
        aria-label={name}
        className="flex flex-col gap-1 rounded-2xl bg-surface p-2"
      >
        <div className="flex items-center gap-1">
          {handle}
          <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <GroupBadge label={labels.get(item.row.id)} />
            <h2 className="font-medium">{name}</h2>
          </div>
          <button
            type="button"
            aria-label={t("routines.editor.remove", { name })}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted"
            onClick={() => {
              queue((ctx) => removeRoutineExercise(ctx, item.row.id));
              offerUndo(t("routines.editor.removed", { name }), () => {
                queue((ctx) => restoreRoutineExercise(ctx, item.row.id));
              });
            }}
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Counter
            label={t("routines.editor.sets")}
            value={item.row.target_sets}
            min={SETS_MIN}
            max={SETS_MAX}
            decLabel={t("routines.editor.setsDown")}
            incLabel={t("routines.editor.setsUp")}
            onChange={(sets) => {
              queue((ctx) => updateRoutineExercise(ctx, item.row.id, { sets }));
            }}
          />
          {!timedMode(item.exercise.id) && !step && (
            <Counter
              label={t("routines.editor.reps")}
              value={reps}
              min={REPS_MIN}
              max={REPS_MAX}
              decLabel={t("log.repsDown")}
              incLabel={t("log.repsUp")}
              onChange={(next) => {
                queue((ctx) =>
                  updateRoutineExercise(ctx, item.row.id, { reps: next }),
                );
              }}
            />
          )}
        </div>
        <div className="flex flex-wrap gap-x-2">
          {eligible && (
            <button
              type="button"
              className="min-h-11 rounded-xl bg-bg px-3 text-left text-sm font-medium text-accent [overflow-wrap:anywhere]"
              onClick={() => {
                setProgressionId(item.row.id);
              }}
            >
              {step
                ? t("progression.summary", {
                    min: reps,
                    max: item.row.target_reps_max,
                    step: new Intl.NumberFormat(i18n.language).format(step),
                  })
                : t("progression.title")}
            </button>
          )}
          {items.length >= 2 && (
            <button
              type="button"
              className="min-h-11 self-start px-2 text-sm font-medium text-accent"
              onClick={() => {
                setGrouping(item.row.id);
              }}
            >
              {t(labels.has(item.row.id) ? "groups.edit" : "groups.create")}
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-3 p-4">
      <header className="flex items-center gap-2">
        <Link
          to="/workout"
          search={{ plan }}
          aria-label={t("nav.workout")}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted"
        >
          <BackIcon />
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-2xl font-bold">
          {routine.name}
        </h1>
        <button
          type="button"
          aria-label={t("log.options", { name: routine.name })}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted"
          onClick={() => {
            setDialog("menu");
          }}
        >
          <span aria-hidden="true">⋮</span>
        </button>
      </header>

      {items.length === 0 && (
        <EmptyMessage pose="journal">{t("routines.editor.empty")}</EmptyMessage>
      )}
      <SortableExercises
        items={items}
        idOf={itemId}
        onMove={(id, to) => {
          queue((ctx) => moveRoutineExercise(ctx, id, to));
        }}
        renderItem={renderItem}
      />
      <button
        type="button"
        className="min-h-11 rounded-2xl border border-dashed border-border font-medium text-accent"
        onClick={() => {
          setDialog("picker");
        }}
      >
        {t("log.addExercise")}
      </button>
      {canStart && (
        <button
          type="button"
          aria-label={t("routines.startNamed", { name: routine.name })}
          disabled={action.pending}
          className="action action-primary disabled:opacity-50"
          onClick={() => {
            action.run(
              (ctx) =>
                startFromRoutine(ctx, routine.id, new Date(), deviceTimeZone()),
              nav.open,
            );
          }}
        >
          {t("routines.start")}
        </button>
      )}

      {progression && (
        <ProgressionSheet
          item={progression}
          name={nameOf(progression)}
          close={() => {
            setProgressionId(null);
          }}
          save={(patch) => {
            queue((ctx) => saveProgression(ctx, progression.row.id, patch));
            setProgressionId(null);
          }}
        />
      )}
      {grouping && (
        <GroupSheet
          anchor={grouping}
          items={items}
          close={() => {
            setGrouping(null);
          }}
          save={(ids) => {
            queue((ctx) =>
              saveGroup(ctx, "routine_exercises", routine.id, grouping, ids),
            );
            setGrouping(null);
          }}
        />
      )}
      {dialog === "menu" && (
        <Menu
          label={t("log.options", { name: routine.name })}
          onClose={close}
          entries={[
            {
              kind: "item",
              label: t("routines.rename"),
              onSelect: () => {
                setDialog("rename");
              },
            },
            {
              kind: "item",
              label: t("routines.delete"),
              danger: true,
              onSelect: () => {
                setDialog("delete");
              },
            },
          ]}
        />
      )}
      {dialog === "rename" && (
        <Popup label={t("routines.rename")} onClose={close}>
          <div className="p-2">
            <NameForm
              initial={routine.name}
              onCancel={close}
              onSave={(name) => {
                close();
                queue((ctx) => renameRoutine(ctx, routine.id, name));
              }}
            />
          </div>
        </Popup>
      )}
      {dialog === "delete" && (
        <ConfirmDialog
          title={t("routines.deleteTitle", { name: routine.name })}
          body={t("routines.deleteBody")}
          confirmLabel={t("routines.delete")}
          cancelLabel={t("common.cancel")}
          danger
          onCancel={close}
          onConfirm={() => {
            close();
            action.run(
              (ctx) => deleteRoutine(ctx, routine.id),
              () => {
                void navigate({ to: "/workout", search: { plan } });
                offerUndo(t("routines.deleted", { name: routine.name }), () => {
                  queue((ctx) => restoreRoutine(ctx, routine.id));
                });
              },
            );
          }}
        />
      )}
      {dialog === "picker" && (
        <ExercisePicker
          onClose={close}
          onAdd={(ids) => {
            close();
            queue((ctx) => addRoutineExercises(ctx, routine.id, ids));
          }}
        />
      )}
    </div>
  );
}
