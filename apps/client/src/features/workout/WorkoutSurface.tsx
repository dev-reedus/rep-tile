import type { Workout } from "@reptile/shared";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { EmptyState } from "../../components/EmptyState.tsx";
import { useDbAction } from "../../db/react/hooks.ts";
import { useQueuedWrite } from "../../db/react/useQueuedWrite.ts";
import { ExercisePicker } from "../exercises/ExercisePicker.tsx";
import {
  addExercises,
  addSet,
  countNotDone,
  finishRemovingNotDone,
  deleteSet,
  moveExercise,
  removeExercise,
  undoDelete,
} from "./actions.ts";
import { ExerciseCard } from "./ExerciseCard.tsx";
import { SortableExercises } from "./SortableExercises.tsx";
import { useUndo } from "./useUndo.tsx";
import { useWorkoutDetail } from "./useWorkoutDetail.ts";
import type { LayoutMode } from "../../shell/layout.ts";
import { discardWorkout, finishWorkout } from "./startWorkout.ts";
import { useWorkoutNav } from "./WorkoutNav.tsx";
import { WorkoutTimer } from "./WorkoutTimer.tsx";

const placement: Record<LayoutMode, string> = {
  // Covers everything, tab bar included.
  phone: "fixed inset-0 z-40",
  // Covers the content area; the sidebar stays.
  tablet: "absolute inset-0 z-30",
  // A column next to the content.
  desktop: "relative h-dvh w-96 shrink-0 border-l border-border",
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
  const [picking, setPicking] = useState(false);
  const [notDone, setNotDone] = useState(0);
  const finishing = useRef(false);
  const addExerciseRef = useRef<HTMLButtonElement>(null);
  // One queue for every edit on this screen, so they land in order.
  const queue = useQueuedWrite();
  const undo = useUndo();
  const { data } = useWorkoutDetail(workout.id);
  const exercises = data?.exercises ?? [];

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
          {t("workout.title")}
        </h2>
        <WorkoutTimer
          startedAt={workout.started_at}
          className="shrink-0 px-3 text-lg"
        />
      </header>
      <div className="flex-1 overflow-y-auto p-1.5">
        {data !== undefined && exercises.length === 0 && (
          <EmptyState
            title={t("workout.surface.empty.title")}
            body={t("workout.surface.empty.body")}
          />
        )}
        <SortableExercises
          items={exercises}
          onMove={(id, to) => {
            queue((ctx) => moveExercise(ctx, workout.id, id, to));
          }}
          renderItem={(item, handle) => {
            const index = exercises.indexOf(item);
            const move = (to: number) => {
              queue((ctx) =>
                moveExercise(ctx, workout.id, item.workoutExercise.id, to),
              );
            };
            return (
              <ExerciseCard
                item={item}
                handle={handle}
                queue={queue}
                extraMenu={[
                  {
                    kind: "item",
                    label: t("log.moveUp"),
                    disabled: index <= 0,
                    onSelect: () => {
                      move(index - 1);
                    },
                  },
                  {
                    kind: "item",
                    label: t("log.moveDown"),
                    disabled: index >= exercises.length - 1,
                    onSelect: () => {
                      move(index + 1);
                    },
                  },
                ]}
                onAddSet={() => {
                  queue((ctx) => addSet(ctx, item.workoutExercise.id));
                }}
                onDeleteSet={(set) => {
                  queue((ctx) => deleteSet(ctx, set.id));
                  undo.offer(t("log.setDeleted"), () => {
                    queue((ctx) => undoDelete(ctx, "sets", set.id));
                  });
                }}
                onRemove={() => {
                  const id = item.workoutExercise.id;
                  queue((ctx) => removeExercise(ctx, id));
                  // The card goes away: keep focus on the list's action.
                  addExerciseRef.current?.focus();
                  undo.offer(t("log.exerciseRemoved"), () => {
                    queue((ctx) => undoDelete(ctx, "workout_exercises", id));
                  });
                }}
              />
            );
          }}
        />
        <button
          ref={addExerciseRef}
          type="button"
          onClick={() => {
            setPicking(true);
          }}
          className="mt-3 min-h-11 w-full rounded-xl border border-dashed border-border font-medium text-accent"
        >
          {t("log.addExercise")}
        </button>
      </div>
      {undo.toast}
      <footer className="flex gap-3 border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          className="min-h-11 rounded-xl px-4 text-danger"
          onClick={() => {
            setConfirming(true);
          }}
        >
          {t("workout.discard")}
        </button>
        <button
          type="button"
          className="min-h-11 flex-1 rounded-xl bg-accent font-semibold text-bg"
          onClick={() => {
            // Through the edit queue so pending set edits land before counting.
            if (finishing.current) return;
            finishing.current = true;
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
                finishing.current = false;
              }
            });
          }}
        >
          {t("workout.finish")}
        </button>
      </footer>
      {picking && (
        <ExercisePicker
          onClose={() => {
            setPicking(false);
          }}
          onAdd={(ids) => {
            setPicking(false);
            queue((ctx) => addExercises(ctx, workout.id, ids));
          }}
        />
      )}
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
            finishing.current = true;
            queue(async (ctx) => {
              try {
                await finishRemovingNotDone(ctx, workout.id);
                nav.finishTo(workout.id);
              } finally {
                finishing.current = false;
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
            action.run((ctx) => discardWorkout(ctx, workout.id), nav.close);
          }}
        />
      )}
    </section>
  );
}
