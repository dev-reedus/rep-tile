import {
  Link,
  useNavigate,
  useRouterState,
  useSearch,
} from "@tanstack/react-router";
import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { DelayedSkeleton } from "../../components/DelayedSkeleton.tsx";
import { EmptyState } from "../../components/EmptyState.tsx";
import { MuscleSetsButton } from "./MuscleSets.tsx";
import { HistoryRow } from "./HistoryRow.tsx";
import { useHistoryList } from "./useHistoryList.ts";

/** Scroll position per history entry, so Back returns to the same place. */
const scrollByEntry = new Map<string, number>();

export function HistoryPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const pages = useSearch({ from: "/history", select: (s) => s.pages ?? 1 });
  const entry = useRouterState({
    select: (s) => s.location.state.__TSR_key ?? "",
  });
  const { data } = useHistoryList(pages);
  // One "now" per visit keeps Today/Yesterday labels stable while scrolling.
  const [now] = useState(() => new Date());
  const rootRef = useRef<HTMLDivElement>(null);
  const restored = useRef(false);
  const loaded = data !== undefined;

  // Remember where this entry was scrolled to when leaving it.
  useLayoutEffect(() => {
    if (!loaded) return;
    const main = rootRef.current?.closest("main") ?? null;
    if (main === null) return;
    return () => {
      scrollByEntry.set(entry, main.scrollTop);
    };
  }, [entry, loaded]);

  // Coming back to the entry: restore once the rows are there.
  useLayoutEffect(() => {
    if (!loaded || restored.current) return;
    restored.current = true;
    const saved = scrollByEntry.get(entry);
    const main = rootRef.current?.closest("main") ?? null;
    if (saved !== undefined && main !== null) main.scrollTop = saved;
  }, [loaded, entry]);

  return (
    <div
      ref={rootRef}
      className="mx-auto flex max-w-2xl flex-col gap-3 p-4 @3xl/page:max-w-none @3xl/page:p-8 @3xl/page:gap-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="page-title">{t("nav.history")}</h1>
        {data && data.rows.length > 0 && <MuscleSetsButton />}
      </div>
      {!loaded && (
        <DelayedSkeleton>
          <div className="grid gap-2 @3xl/page:grid-cols-2 @3xl/page:gap-4">
            {[0, 1, 2, 3].map((id) => (
              <div
                key={id}
                className="grid gap-2 rounded-2xl bg-surface p-3 @3xl/page:p-5"
              >
                <div className="h-4 w-1/4 rounded bg-muted/20" />
                <div className="h-5 w-3/4 rounded bg-muted/25" />
                <div className="h-4 w-1/2 rounded bg-muted/20" />
              </div>
            ))}
          </div>
        </DelayedSkeleton>
      )}
      {data?.rows.length === 0 && (
        <div className="@3xl/page:rounded-3xl @3xl/page:bg-surface">
          <EmptyState
            pose="journal"
            title={t("history.empty.title")}
            body={t("history.empty.body")}
            action={
              <Link
                to="/workout"
                className="action action-primary hidden @3xl/page:inline-flex"
              >
                {t("history.goToWorkout")}
              </Link>
            }
          />
        </div>
      )}
      {data !== undefined && data.rows.length > 0 && (
        <>
          <ol
            aria-label={t("history.listLabel")}
            className="flex flex-col gap-2 @3xl/page:grid @3xl/page:grid-cols-2 @3xl/page:gap-4"
          >
            {data.rows.map((row) => (
              <li key={row.workout.id}>
                <HistoryRow row={row} unit={data.unit} now={now} />
              </li>
            ))}
          </ol>
          {data.hasMore && (
            <button
              type="button"
              onClick={() => {
                void navigate({
                  to: "/history",
                  search: (s) => ({ ...s, pages: pages + 1 }),
                  replace: true,
                });
              }}
              className="min-h-11 rounded-xl border border-border font-medium text-accent"
            >
              {t("history.showMore")}
            </button>
          )}
        </>
      )}
    </div>
  );
}
