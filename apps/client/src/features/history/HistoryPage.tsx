import {
  Link,
  useNavigate,
  useRouterState,
  useSearch,
} from "@tanstack/react-router";
import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  compareMonths,
  isoDay,
  monthOf,
  todayIso,
  type IsoDay,
  type YearMonth,
} from "../../components/calendar.ts";
import { DelayedSkeleton } from "../../components/DelayedSkeleton.tsx";
import { EmptyState } from "../../components/EmptyState.tsx";
import { MonthCalendar } from "../../components/MonthCalendar.tsx";
import { useDbQuery } from "../../db/react/hooks.ts";
import { firstAndLastWorkoutDay } from "../workout/copyQueries.ts";
import { formatVolume } from "./format.ts";
import { HistoryRow } from "./HistoryRow.tsx";
import { MuscleSetsButton } from "./MuscleSets.tsx";
import { useHistoryMonth } from "./useHistoryMonth.ts";

/** Scroll position per history entry, so Back returns to the same place. */
const scrollByEntry = new Map<string, number>();

function Skeleton() {
  return (
    <DelayedSkeleton>
      <div className="grid gap-2">
        {[0, 1, 2, 3].map((id) => (
          <div key={id} className="grid gap-2 rounded-2xl bg-surface p-3">
            <div className="h-4 w-1/4 rounded bg-muted/20" />
            <div className="h-5 w-3/4 rounded bg-muted/25" />
            <div className="h-4 w-1/2 rounded bg-muted/20" />
          </div>
        ))}
      </div>
    </DelayedSkeleton>
  );
}

/** The month in the URL, kept inside the diary's range; a day implies its month. */
function shownMonth(
  search: { month?: string | undefined; day?: string | undefined },
  min: YearMonth,
  max: YearMonth,
  latest: YearMonth,
): { month: YearMonth; day: IsoDay | null } {
  const day = search.day ?? null;
  const from =
    day ?? (search.month === undefined ? null : `${search.month}-01`);
  if (from === null) return { month: latest, day: null };
  const month = monthOf(from);
  if (compareMonths(month, min) < 0) return { month: min, day: null };
  if (compareMonths(month, max) > 0) return { month: max, day: null };
  return { month, day };
}

function Month({ first, last }: { first: IsoDay; last: IsoDay }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const navigate = useNavigate();
  const search = useSearch({ from: "/history" });
  const entry = useRouterState({
    select: (s) => s.location.state.__TSR_key ?? "",
  });
  // One "now" per visit keeps Today/Yesterday labels stable while scrolling.
  const [now] = useState(() => new Date());
  const today = todayIso(now);
  const min = monthOf(first);
  const latest = monthOf(last);
  const max =
    compareMonths(monthOf(today), latest) > 0 ? monthOf(today) : latest;
  const { month, day } = shownMonth(search, min, max, latest);
  const data = useHistoryMonth(month);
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

  const show = (next: { month?: string; day?: string }) => {
    void navigate({
      to: "/history",
      search: (s) => ({ ...s, month: next.month, day: next.day }),
      replace: true,
      resetScroll: false,
    });
  };
  const showMonth = (ym: YearMonth) => {
    show({ month: isoDay(ym, 1).slice(0, 7) });
  };

  const rows =
    data?.rows.filter((r) => day === null || r.workout.local_date === day) ??
    [];
  const heading = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    month: "long",
    ...(day === null
      ? { year: "numeric" }
      : { weekday: "long", day: "numeric" }),
  }).format(new Date(`${day ?? isoDay(month, 1)}T00:00:00Z`));

  return (
    <div
      ref={rootRef}
      className="flex flex-col gap-4 @3xl/page:grid @3xl/page:grid-cols-[22rem_minmax(0,1fr)] @3xl/page:items-start @3xl/page:gap-8"
    >
      <div className="@3xl/page:sticky @3xl/page:top-8">
        <MonthCalendar
          month={month}
          selected={day}
          marked={data?.days ?? new Map()}
          min={min}
          max={max}
          today={today}
          onMonthChange={showMonth}
          onSelect={(d) => {
            if (d === day) showMonth(month);
            else show({ day: d });
          }}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        {data === undefined ? (
          <Skeleton />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <div className="min-w-0" aria-live="polite">
                <h2 className="section-title wrap-anywhere first-letter:uppercase">
                  {heading}
                </h2>
                {rows.length > 0 && (
                  <p className="text-sm text-muted tabular-nums">
                    {t("history.month.count", { count: rows.length })}
                    {" · "}
                    {formatVolume(
                      rows.reduce((sum, r) => sum + r.totals.volumeKg, 0),
                      data.unit,
                      locale,
                    )}
                  </p>
                )}
              </div>
              {day !== null && (
                <button
                  type="button"
                  className="min-h-11 rounded-lg font-medium text-accent"
                  onClick={() => {
                    showMonth(month);
                  }}
                >
                  {t("history.month.showAll")}
                </button>
              )}
            </div>
            {rows.length === 0 ? (
              <p className="py-4 text-muted">
                {t(
                  day === null
                    ? "history.month.empty"
                    : "history.month.emptyDay",
                )}
              </p>
            ) : (
              <ol
                aria-label={t("history.listLabel")}
                className="flex flex-col gap-2"
              >
                {rows.map((row) => (
                  <li key={row.workout.id} className="@container">
                    <HistoryRow
                      row={row}
                      records={data.records.get(row.workout.id) ?? []}
                      unit={data.unit}
                      now={now}
                    />
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function HistoryPage() {
  const { t } = useTranslation();
  const { data: range } = useDbQuery((ctx) => firstAndLastWorkoutDay(ctx), []);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-3 p-4 @3xl/page:max-w-none @3xl/page:gap-6 @3xl/page:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="page-title">{t("nav.history")}</h1>
        {range && <MuscleSetsButton />}
      </div>
      {range === undefined && <Skeleton />}
      {range === null && (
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
      {range && <Month first={range.first} last={range.last} />}
    </div>
  );
}
