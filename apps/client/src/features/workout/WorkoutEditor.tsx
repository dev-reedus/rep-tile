import { exerciseKindFor } from "../exercises/tracking.ts";
import { timedMode } from "@reptile/exercise-data";
import { WarmupSheet } from "./WarmupSheet.tsx";
import { groupLabels } from "@reptile/shared";
import { GroupSheet } from "./GroupSheet.tsx";
import { saveGroup } from "./groups.ts";
import { useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { EmptyState } from "../../components/EmptyState.tsx";
import { ExercisePicker } from "../exercises/ExercisePicker.tsx";
import {
  swapExercise,
  addWarmups,
  undoWarmups,
  addExercises,
  addSet,
  deleteSet,
  moveExercise,
  removeExercise,
  restoreSetWeights,
  switchCardUnit,
  undoDelete,
} from "./actions.ts";
import { ExerciseCard, type SetDoneEvent } from "./ExerciseCard.tsx";
import type { Queue } from "./SetRow.tsx";
import { SortableExercises } from "./SortableExercises.tsx";
import type { useUndo } from "./useUndo.tsx";
import { useWorkoutDetail, type LoggedExercise } from "./useWorkoutDetail.ts";

const workoutExerciseId = (e: LoggedExercise) => e.workoutExercise.id;

export type UndoApi = ReturnType<typeof useUndo>;

/**
 * The editable list of a workout: exercise cards, + Add exercise and the
 * picker. The caller owns the write queue and the undo message (and renders
 * `undo.toast`), so its own buttons can go through the same queue.
 */
export function WorkoutEditor({
  workoutId,
  queue,
  undo,
  emptyState,
  onSetDone,
}: {
  workoutId: string;
  queue: Queue;
  undo: UndoApi;
  /** Shown when the workout has no exercises; defaults to the live-workout hint. */
  emptyState?: ReactNode;
  /** Ticks and unticks (the live workout starts rests from these). */
  onSetDone?: (event: SetDoneEvent) => void;
}) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState<"add" | LoggedExercise | null>(null);
  const [warming, setWarming] = useState<string | null>(null);
  const [grouping, setGrouping] = useState<string | null>(null);
  const addExerciseRef = useRef<HTMLButtonElement>(null);
  const { data } = useWorkoutDetail(workoutId);
  const exercises = data?.exercises ?? [];
  const warmupItem = exercises.find((e) => e.workoutExercise.id === warming);
  const labels = groupLabels(exercises.map((e) => e.workoutExercise));

  return (
    <>
      {data !== undefined &&
        exercises.length === 0 &&
        (emptyState ?? (
          <EmptyState
            pose="lift"
            title={t("workout.surface.empty.title")}
            body={t("workout.surface.empty.body")}
          />
        ))}
      <SortableExercises
        items={exercises}
        idOf={workoutExerciseId}
        onMove={(id, to) => {
          queue((ctx) => moveExercise(ctx, workoutId, id, to));
        }}
        renderItem={(item, handle) => {
          const index = exercises.indexOf(item);
          const move = (to: number) => {
            queue((ctx) =>
              moveExercise(ctx, workoutId, item.workoutExercise.id, to),
            );
          };
          return (
            <ExerciseCard
              item={item}
              groupLabel={labels.get(item.workoutExercise.id)}
              handle={handle}
              queue={queue}
              {...(onSetDone === undefined ? {} : { onSetDone })}
              extraMenu={[
                ...(data?.workout.ended_at === null &&
                !timedMode(item.exercise.id) &&
                exerciseKindFor(item.exercise) === "weighted"
                  ? [
                      {
                        kind: "item" as const,
                        label: t("warmups.title"),
                        onSelect: () => {
                          queue(() => {
                            setWarming(item.workoutExercise.id);
                            return Promise.resolve();
                          });
                        },
                      },
                    ]
                  : []),
                ...(exercises.length >= 2
                  ? [
                      {
                        kind: "item" as const,
                        label: t(
                          labels.has(item.workoutExercise.id)
                            ? "groups.edit"
                            : "groups.create",
                        ),
                        onSelect: () => {
                          setGrouping(item.workoutExercise.id);
                        },
                      },
                    ]
                  : []),
                ...(data?.workout.ended_at === null
                  ? [
                      {
                        kind: "item" as const,
                        label: t("log.swap"),
                        onSelect: () => {
                          setPicking(item);
                        },
                      },
                    ]
                  : []),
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
              onUnit={(unit) => {
                const id = item.workoutExercise.id;
                // Through the queue, so a weight still being typed is saved
                // (in the old unit) before it converts.
                queue(async (ctx) => {
                  const previous = await switchCardUnit(ctx, id, unit);
                  if (previous.length === 0) return;
                  undo.offer(t("log.unitSwitched", { unit }), () => {
                    queue((c) => restoreSetWeights(c, id, previous));
                  });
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
          setPicking("add");
        }}
        className="mt-3 min-h-11 w-full rounded-xl border border-dashed border-border font-medium text-accent"
      >
        {t("log.addExercise")}
      </button>
      {warmupItem && (
        <WarmupSheet
          item={warmupItem}
          close={() => {
            setWarming(null);
          }}
          add={(unit, loads) => {
            setWarming(null);
            queue(async (ctx) => {
              const ids = await addWarmups(
                ctx,
                warmupItem.workoutExercise.id,
                unit,
                loads,
              );
              if (ids.length)
                undo.offer(t("warmups.added"), () => {
                  queue((c) => undoWarmups(c, ids));
                });
            });
          }}
        />
      )}
      {grouping && (
        <GroupSheet
          anchor={grouping}
          items={exercises.map((e) => ({
            row: e.workoutExercise,
            exercise: e.exercise,
          }))}
          close={() => {
            setGrouping(null);
          }}
          save={(ids) => {
            queue((ctx) =>
              saveGroup(ctx, "workout_exercises", workoutId, grouping, ids),
            );
            setGrouping(null);
          }}
        />
      )}
      {picking && (
        <ExercisePicker
          {...(picking === "add"
            ? {}
            : { replaceId: picking.workoutExercise.exercise_id })}
          onClose={() => {
            setPicking(null);
          }}
          onAdd={(ids) => {
            setPicking(null);
            if (picking === "add")
              queue((ctx) => addExercises(ctx, workoutId, ids));
            else {
              const [id] = ids;
              if (id)
                queue((ctx) =>
                  swapExercise(ctx, picking.workoutExercise.id, id),
                );
            }
          }}
        />
      )}
    </>
  );
}
