import { Link, useParams } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { EmptyState } from "../../components/EmptyState.tsx";
import { EditWorkoutLayer } from "./EditWorkoutLayer.tsx";
import { SummaryView } from "./SummaryView.tsx";
import { useWorkoutSummary } from "./useWorkoutSummary.ts";

export function WorkoutSummaryPage() {
  const { t } = useTranslation();
  const { workoutId } = useParams({ from: "/history/$workoutId" });
  const { data } = useWorkoutSummary(workoutId);
  const [editing, setEditing] = useState(false);
  const editRef = useRef<HTMLButtonElement>(null);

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
      <div className="contents" inert={editing}>
        <header className="flex items-center gap-2">
          <Link
            to="/history"
            activeOptions={{ exact: true }}
            className="flex min-h-11 items-center gap-1 rounded-lg pr-3 text-accent"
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
            className="min-h-11 rounded-xl border border-border px-4 font-medium text-accent"
          >
            {t("history.edit.edit")}
          </button>
        </header>
        <SummaryView data={data} />
      </div>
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
