import type { Workout } from "@reptile/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { useQueuedWrite } from "../../db/react/useQueuedWrite.ts";
import type { LayoutMode } from "../../shell/layout.ts";
import { useLayoutMode } from "../../shell/useLayoutMode.ts";
import { countNotDone, removeNotDone } from "../workout/actions.ts";
import { useActiveWorkout } from "../workout/useActiveWorkout.ts";
import { useUndo } from "../workout/useUndo.tsx";
import { WorkoutEditor } from "../workout/WorkoutEditor.tsx";
import { updateWorkoutTimes } from "./actions.ts";
import { EditTimes } from "./EditTimes.tsx";

// Like the live workout surface: its own screen, so the picker and long
// lists never depend on how far the page underneath was scrolled.
const placement: Record<LayoutMode, string> = {
  phone: "fixed inset-0 z-40",
  tablet: "absolute inset-0 z-30",
  desktop: "absolute inset-0 z-30",
};

/** Edits a finished workout in place; every change is saved at once. */
export function EditWorkoutLayer({
  workout,
  onDone,
}: {
  workout: Workout;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const mode = useLayoutMode();
  const queue = useQueuedWrite();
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
      className={`${placement[mode]} flex flex-col bg-surface pt-[env(safe-area-inset-top)]`}
    >
      <header className="flex flex-col gap-2 border-b border-border p-3">
        <div className="flex items-center gap-2">
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="min-w-0 flex-1 truncate text-lg font-semibold outline-none"
          >
            {t("history.edit.title")}
          </h2>
          <button
            type="button"
            onClick={done}
            className="min-h-11 shrink-0 rounded-xl bg-accent px-4 font-semibold text-bg"
          >
            {t("history.edit.done")}
          </button>
        </div>
        <EditTimes
          workout={workout}
          activeStartedAt={active.data?.started_at ?? null}
          onSave={(times) => {
            queue((ctx) => updateWorkoutTimes(ctx, workout.id, times));
          }}
        />
      </header>
      <div className="flex-1 overflow-y-auto p-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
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
