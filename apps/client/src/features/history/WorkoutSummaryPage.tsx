import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { EmptyState } from "../../components/EmptyState.tsx";
import { Menu } from "../../components/Popup.tsx";
import { useDbAction } from "../../db/react/hooks.ts";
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

  if (data === undefined) return null;
  if (data === null) {
    return (
      <EmptyState
        title={t("history.notFound.title")}
        body={t("history.notFound.body")}
        action={
          <Link
            to="/history"
            className="inline-flex min-h-11 items-center rounded-xl bg-accent px-5 font-semibold text-bg"
          >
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
            >
              <span aria-hidden>‹</span>
              {t("history.back")}
            </Link>
            <span className="flex-1" />
            <button
              ref={editRef}
              type="button"
              onClick={() => {
                setEditing(true);
              }}
              className="min-h-11 shrink-0 rounded-xl border border-border px-4 font-medium text-accent"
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
                void navigate({ to: "/history", replace: true });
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
