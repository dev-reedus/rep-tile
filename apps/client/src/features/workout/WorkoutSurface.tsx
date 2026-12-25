import type { Workout } from "@reptile/shared";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { useDbAction, useDbQuery } from "../../db/react/hooks.ts";
import { usePlatform } from "../../platform/PlatformContext.tsx";
import { RestBar } from "../rest/RestBar.tsx";
import { useRest } from "../rest/RestProvider.tsx";
import { getRestFeedback } from "../rest/restStore.ts";
import { restDurationFor } from "../rest/restTimer.ts";
import type { SetDoneEvent } from "./ExerciseCard.tsx";
import { useQueuedWrite } from "../../db/react/useQueuedWrite.ts";
import { countNotDone, finishRemovingNotDone } from "./actions.ts";
import { NoteField } from "./NoteField.tsx";
import { updateWorkoutNote } from "./notes.ts";
import { useUndo } from "./useUndo.tsx";
import { WorkoutEditor } from "./WorkoutEditor.tsx";
import type { LayoutMode } from "../../shell/layout.ts";
import { discardWorkout, finishWorkout } from "./startWorkout.ts";
import { useWorkoutNav } from "./WorkoutNav.tsx";
import { WorkoutTimer } from "./WorkoutTimer.tsx";

const placement: Record<LayoutMode, string> = {
  // Keep overlays opaque from the first frame as the page underneath switches to Resume.
  phone: "fixed inset-0 z-40",
  // Covers the content area; the sidebar stays.
  tablet: "absolute inset-0 z-30",
  // A column next to the content.
  desktop:
    "panel-enter relative h-dvh w-[480px] shrink-0 border-l border-border",
};

export function WorkoutSurface({
  workout,
  mode,
}: {
  workout: Workout;
  mode: LayoutMode;
}) {
  const { t } = useTranslation();
  const action = useDbAction();
  const nav = useWorkoutNav();
  const [confirming, setConfirming] = useState(false);
  const [notDone, setNotDone] = useState(0);
  const finishing = useRef(false);
  const [finishBusy, setFinishBusy] = useState(false);
  const setFinishing = (on: boolean) => {
    finishing.current = on;
    setFinishBusy(on);
  };
  // One queue for every edit on this screen, so they land in order.
  const queue = useQueuedWrite();
  const undo = useUndo();
  const rest = useRest();
  const { haptics } = usePlatform();
  const feedback = useDbQuery((ctx) => getRestFeedback(ctx), []);
  const onSetDone = (e: SetDoneEvent) => {
    if (!e.done) {
      for (const id of e.round?.ids ?? [e.setId]) rest.cancelFor(id);
      return;
    }
    if (feedback.data?.vibration !== false) void haptics.tap();
    if (e.round) {
      if (e.round.next) {
        const row = document.getElementById("workout-set-" + e.round.next);
        row?.focus({ preventScroll: true });
        if (row && typeof row.scrollIntoView === "function")
          row.scrollIntoView({ block: "center" });
      }
      if (!e.round.complete) {
        rest.skip();
        return;
      }
    }
    const durationSec = restDurationFor(e.setType, e.exercise.default_rest_sec);
    if (durationSec === null) return;
    rest.start({
      workoutId: workout.id,
      setId: e.setId,
      exerciseName: e.exerciseName,
      durationSec,
      remember: true,
    });
  };

  return (
    <section
      aria-label={t("workout.title")}
      className={`${placement[mode]} flex flex-col bg-surface pt-[env(safe-area-inset-top)]`}
    >
      <header className="flex items-center gap-2 border-b border-border p-2">
        <button
          type="button"
          className="min-h-11 min-w-11 rounded-lg text-muted"
          aria-label={t("workout.minimize")}
          onClick={nav.minimize}
        >
          <svg
            viewBox="0 0 24 24"
            className="mx-auto h-6 w-6"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
        <h2 className="min-w-0 flex-1 truncate text-lg font-semibold">
          {workout.title ?? t("workout.title")}
        </h2>
        <WorkoutTimer
          startedAt={workout.started_at}
          className="shrink-0 rounded-full bg-tonal px-3 py-1 text-lg font-bold text-on-tonal tabular-nums"
        />
      </header>
      <div className="flex-1 overflow-y-auto p-1.5">
        <WorkoutEditor
          workoutId={workout.id}
          queue={queue}
          undo={undo}
          onSetDone={onSetDone}
        />
        <div className="mt-3 px-1">
          <NoteField
            label={t("workout.note")}
            initial={workout.notes ?? ""}
            onSave={(text) => {
              const id = workout.id;
              queue((ctx) => updateWorkoutNote(ctx, id, text));
            }}
          />
        </div>
      </div>
      <RestBar />
      {undo.toast}
      {/* Large text: Finish takes its own full-width line instead of
          running off the screen. */}
      <footer className="flex flex-wrap gap-3 border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          className="action text-danger"
          onClick={() => {
            setConfirming(true);
          }}
        >
          {t("workout.discard")}
        </button>
        <button
          type="button"
          className="action action-primary flex-1 disabled:opacity-60"
          disabled={finishBusy}
          onClick={() => {
            // Through the edit queue so pending set edits land before counting.
            if (finishing.current) return;
            // A note still being typed saves first (iOS may not blur on tap).
            if (document.activeElement instanceof HTMLElement)
              document.activeElement.blur();
            setFinishing(true);
            queue(async (ctx) => {
              try {
                const n = await countNotDone(ctx, workout.id);
                if (n === 0) {
                  await finishWorkout(ctx, workout.id);
                  nav.finishTo(workout.id);
                } else {
                  setNotDone(n);
                }
              } finally {
                setFinishing(false);
              }
            });
          }}
        >
          {t("workout.finish")}
        </button>
      </footer>
      {notDone > 0 && (
        <ConfirmDialog
          title={t("workout.finishConfirm.title")}
          body={t("workout.finishConfirm.body", { count: notDone })}
          confirmLabel={t("workout.finishConfirm.confirm")}
          cancelLabel={t("workout.finishConfirm.cancel")}
          onCancel={() => {
            setNotDone(0);
          }}
          onConfirm={() => {
            setNotDone(0);
            if (finishing.current) return;
            setFinishing(true);
            queue(async (ctx) => {
              try {
                await finishRemovingNotDone(ctx, workout.id);
                nav.finishTo(workout.id);
              } finally {
                setFinishing(false);
              }
            });
          }}
        />
      )}
      {confirming && (
        <ConfirmDialog
          title={t("workout.discardConfirm.title")}
          body={t("workout.discardConfirm.body")}
          confirmLabel={t("workout.discardConfirm.confirm")}
          cancelLabel={t("common.cancel")}
          danger
          onCancel={() => {
            setConfirming(false);
          }}
          onConfirm={() => {
            setConfirming(false);
            action.run((ctx) => discardWorkout(ctx, workout.id), nav.leave);
          }}
        />
      )}
    </section>
  );
}
