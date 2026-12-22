import { BODY_AREAS } from "@reptile/shared";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  addMonths,
  compareMonths,
  dayOfMonth,
  daysInMonth,
  isoDay,
  monthGrid,
  monthOf,
  shiftDay,
  weekdayOf,
  weekStartFor,
  type DayMark,
  type IsoDay,
  type YearMonth,
} from "./calendar.ts";
import { AreaDot } from "./AreaDot.tsx";
import { ChevronLeftIcon } from "./icons.tsx";
import { Popup } from "./Popup.tsx";

const SWIPE_PX = 50;

const utc = (day: IsoDay) => new Date(`${day}T00:00:00Z`);
const sameMonth = (a: YearMonth, b: YearMonth) => compareMonths(a, b) === 0;

/**
 * One month as a grid of day buttons. Marked days (workouts) get a
 * dot per body area trained, explained by a legend below; the count and areas
 * are in their name. One tab stop; arrows, Home/End and
 * PageUp/PageDown move between days and months. ‹ ›, a horizontal swipe or
 * the month title (month list) change the month within `min`–`max`.
 */
export function MonthCalendar({
  month,
  selected,
  marked,
  min,
  max,
  today,
  onSelect,
  onMonthChange,
}: {
  month: YearMonth;
  selected: IsoDay | null;
  marked: ReadonlyMap<IsoDay, DayMark>;
  min: YearMonth;
  max: YearMonth;
  today: IsoDay;
  onSelect: (day: IsoDay) => void;
  onMonthChange: (month: YearMonth) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const weekStart = weekStartFor(lang);
  const [focusDay, setFocusDay] = useState<IsoDay | null>(null);
  const [picking, setPicking] = useState(false);
  const gridRef = useRef<HTMLTableElement>(null);
  const wantFocus = useRef(false);
  const swipeX = useRef<number | null>(null);

  const monthName = (ym: YearMonth) =>
    new Intl.DateTimeFormat(lang, {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(utc(isoDay(ym, 1)));
  const fullDate = new Intl.DateTimeFormat(lang, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
  const weekday = (style: "long" | "narrow") =>
    new Intl.DateTimeFormat(lang, { weekday: style, timeZone: "UTC" });

  const inMonth = (day: IsoDay | null): day is IsoDay =>
    day !== null && sameMonth(monthOf(day), month);
  const firstMarked = [...marked.keys()].filter(inMonth).sort()[0];
  const focus: IsoDay = inMonth(focusDay)
    ? focusDay
    : inMonth(selected)
      ? selected
      : (firstMarked ?? (inMonth(today) ? today : isoDay(month, 1)));

  useEffect(() => {
    if (!wantFocus.current) return;
    wantFocus.current = false;
    gridRef.current
      ?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)
      ?.focus();
  }, [focus]);

  const canPrev = compareMonths(month, min) > 0;
  const canNext = compareMonths(month, max) < 0;
  const goMonth = (n: number) => {
    const next = addMonths(month, n);
    if (compareMonths(next, min) < 0 || compareMonths(next, max) > 0) return;
    setFocusDay(null);
    onMonthChange(next);
  };

  const moveTo = (day: IsoDay) => {
    const target = monthOf(day);
    if (compareMonths(target, min) < 0 || compareMonths(target, max) > 0)
      return;
    wantFocus.current = true;
    setFocusDay(day);
    if (!sameMonth(target, month)) onMonthChange(target);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, day: IsoDay) => {
    const weekPos = (weekdayOf(day) - weekStart + 7) % 7;
    const byMonth = (n: number) => {
      const ym = addMonths(monthOf(day), n);
      return isoDay(ym, Math.min(dayOfMonth(day), daysInMonth(ym)));
    };
    const next: Record<string, () => IsoDay> = {
      ArrowLeft: () => shiftDay(day, -1),
      ArrowRight: () => shiftDay(day, 1),
      ArrowUp: () => shiftDay(day, -7),
      ArrowDown: () => shiftDay(day, 7),
      Home: () => shiftDay(day, -weekPos),
      End: () => shiftDay(day, 6 - weekPos),
      PageUp: () => byMonth(-1),
      PageDown: () => byMonth(1),
    };
    const go = next[e.key];
    if (go === undefined) return;
    e.preventDefault();
    moveTo(go());
  };

  const dayName = (day: IsoDay) => {
    const date = fullDate.format(utc(day));
    const mark = marked.get(day);
    let base = date;
    if (mark !== undefined) {
      base = t("calendar.dayWorkouts", { date, count: mark.count });
      if (mark.areas.length > 0)
        base = t("calendar.dayAreas", {
          day: base,
          areas: mark.areas.map((a) => t(`areas.${a}`)).join(", "),
        });
    }
    return day === today ? `${base}, ${t("calendar.today")}` : base;
  };

  const inView = new Set([...marked.values()].flatMap((m) => m.areas));
  const legend = BODY_AREAS.filter((a) => inView.has(a));

  const title = monthName(month);
  const headers = monthGrid(month, weekStart)[0]?.map((_, i) =>
    // A known week (4–10 Jan 2026 is Sunday–Saturday) gives the names.
    utc(`2026-01-${String(4 + ((weekStart + i) % 7)).padStart(2, "0")}`),
  );

  const months: YearMonth[] = [];
  for (let ym = max; compareMonths(ym, min) >= 0; ym = addMonths(ym, -1))
    months.push(ym);

  const navClass =
    "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted disabled:opacity-30";

  return (
    <div
      data-no-tab-swipe
      className="@container flex touch-pan-y flex-col gap-2"
      onPointerDown={(e) => {
        swipeX.current = e.clientX;
      }}
      onPointerCancel={() => {
        swipeX.current = null;
      }}
      onPointerUp={(e) => {
        const start = swipeX.current;
        swipeX.current = null;
        if (start === null) return;
        const dx = e.clientX - start;
        if (Math.abs(dx) > SWIPE_PX) goMonth(dx > 0 ? -1 : 1);
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-1">
        <button
          type="button"
          aria-label={t("calendar.prev")}
          disabled={!canPrev}
          className={navClass}
          onClick={() => {
            goMonth(-1);
          }}
        >
          <ChevronLeftIcon />
        </button>
        <button
          type="button"
          aria-label={`${title}, ${t("calendar.pickMonth")}`}
          aria-haspopup="dialog"
          className="order-first min-h-11 basis-full rounded-lg font-semibold capitalize @[16rem]:order-none @[16rem]:flex-1 @[16rem]:basis-0"
          onClick={() => {
            setPicking(true);
          }}
        >
          {title}
        </button>
        <button
          type="button"
          aria-label={t("calendar.next")}
          disabled={!canNext}
          className={navClass}
          onClick={() => {
            goMonth(1);
          }}
        >
          <ChevronLeftIcon className="h-6 w-6 rotate-180" />
        </button>
      </div>
      <table
        ref={gridRef}
        role="grid"
        aria-label={title}
        className="w-full table-fixed"
      >
        <thead>
          <tr>
            {headers?.map((d) => (
              <th
                key={d.toISOString()}
                scope="col"
                aria-label={weekday("long").format(d)}
                className="pb-1 text-xs font-normal text-muted"
              >
                <span aria-hidden="true">{weekday("narrow").format(d)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthGrid(month, weekStart).map((week) => (
            <tr key={week.find((d) => d !== null) ?? ""}>
              {week.map((day, i) => {
                if (day === null)
                  return <td key={`pad-${String(i)}`} role="gridcell" />;
                const mark = marked.get(day);
                return (
                  <td
                    key={day}
                    role="gridcell"
                    aria-selected={day === selected}
                    className="p-0.5"
                  >
                    <button
                      type="button"
                      data-day={day}
                      tabIndex={day === focus ? 0 : -1}
                      aria-label={dayName(day)}
                      onKeyDown={(e) => {
                        onKeyDown(e, day);
                      }}
                      onFocus={() => {
                        setFocusDay(day);
                      }}
                      onClick={() => {
                        setFocusDay(day);
                        onSelect(day);
                      }}
                      className={`flex h-11 w-full flex-col items-center justify-center gap-0.5 rounded-lg tabular-nums ${
                        day === selected
                          ? "bg-tonal font-bold ring-2 ring-accent"
                          : ""
                      } ${day === today ? "font-bold text-accent" : ""}`}
                    >
                      <span aria-hidden="true" className="leading-tight">
                        {dayOfMonth(day)}
                      </span>
                      {mark !== undefined && (
                        <span
                          aria-hidden="true"
                          className="flex flex-wrap justify-center gap-0.5"
                        >
                          {mark.areas.map((a) => (
                            <AreaDot key={a} area={a} />
                          ))}
                          {mark.areas.length === 0 && (
                            <span className="size-[7px] rounded-full bg-muted" />
                          )}
                        </span>
                      )}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {legend.length > 0 && (
        // Screen readers get the areas from each day's name.
        <ul
          aria-hidden="true"
          className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-muted"
        >
          {legend.map((a) => (
            <li key={a} className="flex items-center gap-1.5">
              <AreaDot area={a} />
              {t(`areas.${a}`)}
            </li>
          ))}
        </ul>
      )}
      {picking && (
        <Popup
          label={t("calendar.pickMonth")}
          onClose={() => {
            setPicking(false);
          }}
        >
          <div className="flex max-h-[60vh] flex-col gap-1 overflow-y-auto p-2">
            <h2 className="font-semibold">{t("calendar.pickMonth")}</h2>
            {months.map((ym) => (
              <button
                key={isoDay(ym, 1)}
                type="button"
                aria-current={sameMonth(ym, month) ? "true" : undefined}
                className="min-h-11 rounded-xl px-4 text-left capitalize aria-[current=true]:font-semibold aria-[current=true]:text-accent"
                onClick={() => {
                  setPicking(false);
                  setFocusDay(null);
                  onMonthChange(ym);
                }}
              >
                {monthName(ym)}
              </button>
            ))}
          </div>
        </Popup>
      )}
    </div>
  );
}
