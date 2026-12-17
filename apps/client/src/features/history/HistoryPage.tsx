import {
  Link,
  useNavigate,
  useRouterState,
  useSearch,
} from "@tanstack/react-router";
import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { EmptyState } from "../../components/EmptyState.tsx";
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

  if (data === undefined) return null;
  if (data.rows.length === 0) {
    return (
      <div className="@3xl/page:p-8">
        <h1 className="hidden @3xl/page:block text-2xl font-bold">
          {t("nav.history")}
        </h1>
        <div className="@3xl/page:mt-6 @3xl/page:rounded-3xl @3xl/page:bg-surface">
          <EmptyState
            pose="journal"
            title={t("history.empty.title")}
            body={t("history.empty.body")}
            action={
              <Link
                to="/workout"
                className="hidden @3xl/page:inline-flex min-h-11 items-center rounded-xl bg-accent px-5 font-semibold text-bg"
              >
                {t("history.goToWorkout")}
              </Link>
            }
          />
        </div>
      </div>
    );
  }
  return (
    <div
      ref={rootRef}
      className="mx-auto flex max-w-2xl flex-col gap-3 p-4 @3xl/page:max-w-none @3xl/page:p-8 @3xl/page:gap-6"
    >
      <h1 className="text-2xl font-bold">{t("nav.history")}</h1>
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
    </div>
  );
}
