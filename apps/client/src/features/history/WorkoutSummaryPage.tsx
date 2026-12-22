import {
  Link,
  useCanGoBack,
  useNavigate,
  useParams,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { EmptyState } from "../../components/EmptyState.tsx";
import { Menu } from "../../components/Popup.tsx";
import { ChevronLeftIcon } from "../../components/icons.tsx";
import { useDbAction } from "../../db/react/hooks.ts";
import { deviceTimeZone, startFromWorkout } from "../workout/startWorkout.ts";
import { useActiveWorkout } from "../workout/useActiveWorkout.ts";
import { useWorkoutNav } from "../workout/WorkoutNav.tsx";
import { deleteWorkout } from "./actions.ts";
import { EditWorkoutLayer } from "./EditWorkoutLayer.tsx";
import { historyDateLabel } from "./format.ts";
import { SummaryView } from "./SummaryView.tsx";
import { useWorkoutSummary } from "./useWorkoutSummary.ts";

export function WorkoutSummaryPage() {
  const { t, i18n } = useTranslation();
  const { workoutId } = useParams({ from: "/history/$workoutId" });
  const { data } = useWorkoutSummary(workoutId);
  const [editing, setEditing] = useState(false);
  const [menu, setMenu] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const editRef = useRef<HTMLButtonElement>(null);
  const action = useDbAction();
  const navigate = useNavigate();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const fromHistory = useRouterState({
    select: (s) => s.location.state.fromHistory === true,
  });
  const active = useActiveWorkout();
  const nav = useWorkoutNav();

  if (data === undefined) return null;
  if (data === null) {
    return (
      <EmptyState
        pose="search"
        title={t("history.notFound.title")}
        body={t("history.notFound.body")}
        action={
          <Link to="/history" className="action action-primary items-center">
            {t("history.notFound.link")}
          </Link>
        }
      />
    );
  }

  return (
    <section
      aria-label={t("history.summary.title")}
      className="mx-auto flex max-w-2xl flex-col gap-2 p-4"
    >
      {!editing && (
        <div className="contents">
          <header className="flex flex-wrap items-center gap-2">
            <Link
              to="/history"
              activeOptions={{ exact: true }}
              className="flex min-h-11 shrink-0 items-center gap-1 rounded-lg pr-3 text-accent"
              onClick={(e) => {
                // Back to the same month, day and scroll position.
                if (fromHistory && canGoBack) {
                  e.preventDefault();
                  router.history.back();
                }
              }}
            >
              <ChevronLeftIcon />
              {t("history.back")}
            </Link>
            <span className="flex-1" />
            <button
              ref={editRef}
              type="button"
              onClick={() => {
                setEditing(true);
              }}
              className="action action-tonal shrink-0"
            >
              {t("history.edit.edit")}
            </button>
            <button
              type="button"
              aria-label={t("history.actions")}
              onClick={() => {
                setMenu(true);
              }}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-xl text-muted"
            >
              <span aria-hidden="true">⋮</span>
            </button>
          </header>
          <SummaryView data={data} />
          {!active.loading && (active.data ?? null) === null && (
            <button
              type="button"
              disabled={action.pending}
              className="action action-tonal mt-2"
              onClick={() => {
                action.run(
                  (ctx) =>
                    startFromWorkout(
                      ctx,
                      data.workout.id,
                      new Date(),
                      deviceTimeZone(),
                    ),
                  nav.open,
                );
              }}
            >
              {t("history.repeat")}
            </button>
          )}
        </div>
      )}
      {menu && (
        <Menu
          label={t("history.actions")}
          onClose={() => {
            setMenu(false);
          }}
          entries={[
            {
              kind: "item",
              label: t("history.delete.action"),
              danger: true,
              onSelect: () => {
                setConfirming(true);
              },
            },
          ]}
        />
      )}
      {confirming && (
        <ConfirmDialog
          title={t("history.delete.title")}
          body={t("history.delete.body", {
            date: historyDateLabel(
              data.workout.started_at,
              data.workout.timezone,
              new Date(),
              i18n.language,
              t,
            ),
            count: data.summary.setsDone,
          })}
          confirmLabel={t("history.delete.confirm")}
          cancelLabel={t("common.cancel")}
          danger
          onCancel={() => {
            setConfirming(false);
          }}
          onConfirm={() => {
            setConfirming(false);
            action.run(
              (ctx) => deleteWorkout(ctx, workoutId),
              () => {
                void navigate({
                  to: "/history",
                  search: fromHistory
                    ? { month: data.workout.local_date.slice(0, 7) }
                    : {},
                  replace: true,
                });
              },
            );
          }}
        />
      )}
      {editing && (
        <EditWorkoutLayer
          workout={data.workout}
          onDone={() => {
            setEditing(false);
            // The layer goes away: back to where editing started.
            requestAnimationFrame(() => editRef.current?.focus());
          }}
        />
      )}
    </section>
  );
}
