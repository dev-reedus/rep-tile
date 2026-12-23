import type { Workout } from "@reptile/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { useQueuedWrite } from "../../db/react/useQueuedWrite.ts";
import { countNotDone, removeNotDone } from "../workout/actions.ts";
import { useActiveWorkout } from "../workout/useActiveWorkout.ts";
import { useUndo } from "../workout/useUndo.tsx";
import type { Queue } from "../workout/SetRow.tsx";
import { markPastHistoryChanged } from "../workout/useWorkoutDetail.ts";
import { WorkoutEditor } from "../workout/WorkoutEditor.tsx";
import { updateWorkoutTimes, updateWorkoutTitle } from "./actions.ts";
import { EditTimes } from "./EditTimes.tsx";
import { TitleField } from "./TitleField.tsx";
import { NoteField } from "../workout/NoteField.tsx";
import { updateWorkoutNote } from "../workout/notes.ts";

// Fills the content area (main is its positioning box) and scrolls on its
// own, so the picker never depends on the page's scroll; the tab bar and
// the live workout's bar stay reachable. No z-index here: it would cover the
// phone dock, or trap the picker and dialogs below it.
/** Edits a finished workout in place; every change is saved at once. */
export function EditWorkoutLayer({
  workout,
  onDone,
}: {
  workout: Workout;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const write = useQueuedWrite();
  // Every edit here changes a past workout: open workouts must reload
  // "Last:" and records.
  const queue: Queue = (fn) => {
    write((ctx) => {
      markPastHistoryChanged();
      return fn(ctx);
    });
  };
  const undo = useUndo();
  const active = useActiveWorkout();
  const [notDone, setNotDone] = useState(0);
  const leaving = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const done = () => {
    // Through the queue so pending edits land before counting.
    if (leaving.current) return;
    leaving.current = true;
    // A field still being edited saves first (iOS may not blur on tap).
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur();
    queue(async (ctx) => {
      try {
        const n = await countNotDone(ctx, workout.id);
        if (n === 0) onDone();
        else setNotDone(n);
      } finally {
        leaving.current = false;
      }
    });
  };

  return (
    <section
      aria-label={t("history.edit.title")}
      className="absolute inset-0 flex flex-col bg-surface pt-[env(safe-area-inset-top)] pb-[var(--dock-clearance,env(safe-area-inset-bottom))]"
    >
      <header className="flex flex-col gap-2 border-b border-border p-3">
        <div className="flex items-center gap-2">
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="min-w-0 flex-1 truncate text-lg font-semibold outline-none"
          >
            {workout.title === null
              ? t("history.edit.title")
              : t("history.edit.titleNamed", { name: workout.title })}
          </h2>
          <button
            type="button"
            onClick={done}
            className="action action-primary shrink-0"
          >
            {t("history.edit.done")}
          </button>
        </div>
        <TitleField
          initial={workout.title ?? ""}
          onSave={(title) => {
            queue((ctx) => updateWorkoutTitle(ctx, workout.id, title));
          }}
        />
        <label className="flex flex-col text-sm text-muted">
          <span aria-hidden="true">{t("workout.note")}</span>
          <NoteField
            label={t("workout.note")}
            initial={workout.notes ?? ""}
            onSave={(text) => {
              queue((ctx) => updateWorkoutNote(ctx, workout.id, text));
            }}
          />
        </label>
        <EditTimes
          workout={workout}
          activeStartedAt={active.data?.started_at ?? null}
          onSave={(times) => {
            queue((ctx) => updateWorkoutTimes(ctx, workout.id, times));
          }}
        />
      </header>
      <div className="flex-1 overflow-y-auto p-1.5">
        <WorkoutEditor
          workoutId={workout.id}
          queue={queue}
          undo={undo}
          emptyState={<p className="p-4 text-muted">{t("history.noSets")}</p>}
        />
      </div>
      {undo.toast}
      {notDone > 0 && (
        <ConfirmDialog
          title={t("history.edit.removeTitle")}
          body={t("workout.finishConfirm.body", { count: notDone })}
          confirmLabel={t("history.edit.removeConfirm")}
          cancelLabel={t("workout.finishConfirm.cancel")}
          onCancel={() => {
            setNotDone(0);
          }}
          onConfirm={() => {
            setNotDone(0);
            queue(async (ctx) => {
              await removeNotDone(ctx, workout.id);
              onDone();
            });
          }}
        />
      )}
    </section>
  );
}
