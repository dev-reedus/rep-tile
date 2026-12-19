import { BackToTop, type ListJump } from "./ListNavigation.tsx";
import type { Exercise } from "@reptile/shared";
import { Link } from "@tanstack/react-router";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  useImperativeHandle,
  type Ref,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { ExerciseThumb } from "../../components/ExerciseMedia.tsx";
import { InfoIcon } from "../../components/icons.tsx";
import { useScrollParent } from "../../components/ScrollParent.tsx";
import type { Language } from "../../i18n/language.ts";
import { exerciseDisplayName } from "./names.ts";

type Props = {
  exercises: readonly Exercise[];
  lang: Language;
  /** Rows become toggle buttons when given. */
  onSelect?: (exercise: Exercise) => void;
  /** With onSelect: an info button beside each row (the how-to). */
  onInfo?: (exercise: Exercise) => void;
  selectedIds?: readonly string[];
  /** Accessible name of the list. */
  label?: string;
  stars?: { saved: ReadonlySet<string>; toggle: (id: string) => void };
  /** Remembers the scroll position under this key while the app runs. */
  restoreKey?: string;
  jump?: Ref<ListJump>;
  stickyHeader?: HTMLElement | null;
};

const ROW_ESTIMATE = 64;
const CARD_ESTIMATE = 88; // Two text lines, vertical padding and the grid gap.
// Two columns once the list is this wide (the desktop page grid).
const TWO_LANES_AT = 704;
const offsets = new Map<string, number>();

/**
 * Exercise rows: thumbnail, display name and muscles. Selectable in the
 * picker; in the tab each opens its progress. Only the rows near the
 * viewport are in the DOM; each announces its position in the whole list.
 */
export function ExerciseList({
  exercises,
  lang,
  onSelect,
  onInfo,
  selectedIds = [],
  label,
  stars,
  restoreKey,
  jump,
  stickyHeader,
}: Props) {
  const { t } = useTranslation();
  const idPrefix = useId();
  const scrollParent = useScrollParent();
  const listRef = useRef<HTMLUListElement>(null);
  const [padding, setPadding] = useState(0);
  const [margin, setMargin] = useState(0);
  const [lanes, setLanes] = useState(1);

  // Where the list starts inside the scroller, and how many columns fit.
  useLayoutEffect(() => {
    const list = listRef.current;
    const scroller = scrollParent;
    if (list === null || scroller === null) return;
    const measure = () => {
      if (stickyHeader)
        setPadding(
          stickyHeader.offsetHeight +
            (parseFloat(getComputedStyle(stickyHeader).top) || 0),
        );
      setMargin(
        list.getBoundingClientRect().top -
          scroller.getBoundingClientRect().top +
          scroller.scrollTop,
      );
      setLanes(
        onSelect === undefined &&
          list.getBoundingClientRect().width >= TWO_LANES_AT
          ? 2
          : 1,
      );
    };
    measure();
    if (typeof ResizeObserver !== "function") return;
    const ro = new ResizeObserver(measure);
    ro.observe(list);
    if (stickyHeader) ro.observe(stickyHeader);
    // Content above the list (chips wrapping, a message) moves it without
    // resizing it: watch the scroller's own children too.
    for (const child of scroller.children)
      if (child !== list) ro.observe(child);
    return () => {
      ro.disconnect();
    };
  }, [scrollParent, onSelect, stickyHeader]);

  // TanStack Virtual returns a mutable instance the React Compiler cannot
  // memoize around: the compiler skips this component, which is intended.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: exercises.length,
    getScrollElement: () => scrollParent,
    estimateSize: () => (lanes === 2 ? CARD_ESTIMATE : ROW_ESTIMATE),
    // A row not laid out (hidden, or no layout engine) keeps the estimate.
    measureElement: (el, entry) =>
      entry?.borderBoxSize[0]?.blockSize ||
      (el as HTMLElement).offsetHeight ||
      ROW_ESTIMATE,
    overscan: 6,
    lanes,
    scrollMargin: margin,
    scrollPaddingStart: padding,
    getItemKey: (i) => exercises[i]?.id ?? i,
    initialOffset: () =>
      restoreKey === undefined ? 0 : (offsets.get(restoreKey) ?? 0),
  });

  // In the desktop grid both columns share one scroll offset. Compensating
  // for both sides would shift the viewport twice for a single row.
  useLayoutEffect(() => {
    virtualizer.shouldAdjustScrollPositionOnItemSizeChange =
      lanes === 2
        ? (item, _delta, instance) =>
            item.lane === 0 && item.start < (instance.scrollOffset ?? 0)
        : undefined;
  }, [lanes, virtualizer]);

  // A distant jump may need several layout passes as measured heights
  // replace estimates, especially in the two-column layout.
  const pendingJump = useRef<number | null>(null);
  function focusJump() {
    const index = pendingJump.current;
    if (index === null) return;
    const target = listRef.current?.querySelector<HTMLElement>(
      `[data-index="${String(index)}"] :is(button,a)`,
    );
    if (!target) return;
    pendingJump.current = null;
    target.focus({ preventScroll: true });
  }
  useImperativeHandle(
    jump,
    () => (index) => {
      pendingJump.current = index;
      virtualizer.scrollToIndex(index, { align: "start" });
      focusJump();
    },
    [virtualizer],
  );
  useLayoutEffect(() => {
    if (!virtualizer.isScrolling) {
      focusJump();
      // A user can interrupt the jump and scroll beyond its target.
      pendingJump.current = null;
    }
  });
  // A new result list (search, filter) starts at the top. The first
  // non-empty one goes back to the remembered place: rows often arrive after
  // mounting, when the empty list had nothing to scroll. Layout effect: no
  // frame of the new list paints at the old offset.
  const seen = useRef<readonly Exercise[] | null>(null);
  useLayoutEffect(() => {
    if (exercises.length === 0) return;
    if (seen.current === null) {
      const saved =
        restoreKey === undefined ? undefined : offsets.get(restoreKey);
      if (saved !== undefined) virtualizer.scrollToOffset(saved);
    } else if (
      seen.current !== exercises &&
      (seen.current.length !== exercises.length ||
        seen.current.some((e, i) => exercises[i]?.id !== e.id))
    ) {
      pendingJump.current = null;
      virtualizer.scrollToOffset(0);
    }
    seen.current = exercises;
  }, [exercises, virtualizer, restoreKey]);

  const offset = virtualizer.scrollOffset;
  useEffect(() => {
    if (restoreKey !== undefined && offset !== null && seen.current !== null)
      offsets.set(restoreKey, offset);
  }, [restoreKey, offset]);

  const items = virtualizer.getVirtualItems();
  const list = (
    <ul
      ref={listRef}
      aria-label={label}
      // The virtualizer already anchors visible rows as heights are measured.
      className="relative [overflow-anchor:none]"
      style={{ height: virtualizer.getTotalSize() }}
    >
      {items.map((item) => {
        const e = exercises[item.index];
        if (e === undefined) return null;
        const name = exerciseDisplayName(e, lang);
        const muscles = e.primary_muscles
          .map((m) => t(`muscles.${m}`))
          .join(", ");
        const body = (
          <>
            <strong className="block font-semibold">{name}</strong>
            <span
              id={`${idPrefix}-${e.id}`}
              className="block text-sm text-muted"
            >
              {muscles} · {t(`equipment.${e.equipment}`)}
            </span>
          </>
        );
        const twoLanes = lanes === 2;
        const style = {
          transform: `translateY(${String(item.start - margin)}px)`,
          left: twoLanes && item.lane === 1 ? "50%" : 0,
          width: twoLanes ? "50%" : "100%",
        };
        const common = {
          "data-index": item.index,
          ref: virtualizer.measureElement,
          "aria-posinset": item.index + 1,
          "aria-setsize": exercises.length,
          style,
        };
        const border =
          !twoLanes && item.index > 0 ? "border-t border-border" : "";
        const star = stars && (
          <button
            type="button"
            aria-label={t("shortcuts.favorite", { name })}
            aria-pressed={stars.saved.has(e.id)}
            className="min-h-11 w-11 shrink-0 self-center text-xl text-muted aria-pressed:text-accent"
            onClick={() => {
              stars.toggle(e.id);
            }}
          >
            <span aria-hidden="true">{stars.saved.has(e.id) ? "★" : "☆"}</span>
          </button>
        );
        if (onSelect === undefined) {
          return (
            <li
              key={item.key}
              {...common}
              className={`absolute top-0 flex ${border} ${twoLanes ? (item.lane === 0 ? "pr-1.5 pb-3" : "pl-1.5 pb-3") : ""}`}
            >
              <Link
                to="/exercises/$exerciseId"
                params={{ exerciseId: e.id }}
                className={`flex min-w-0 flex-1 min-h-11 items-center gap-3 px-4 py-2 ${twoLanes ? "h-full rounded-2xl bg-surface py-4 hover:bg-accent/10" : ""}`}
              >
                <ExerciseThumb exercise={e} />
                <span className="min-w-0 flex-1">{body}</span>
              </Link>
              {star}
            </li>
          );
        }
        const on = selectedIds.includes(e.id);
        return (
          <li
            key={item.key}
            {...common}
            className={`absolute top-0 flex ${border} ${on ? "bg-tonal text-on-tonal" : ""}`}
          >
            <button
              type="button"
              aria-pressed={on}
              aria-label={name}
              aria-describedby={`${idPrefix}-${e.id}`}
              onClick={() => {
                onSelect(e);
              }}
              className="flex min-h-11 min-w-0 flex-1 items-center gap-3 px-4 py-2 text-left"
            >
              <ExerciseThumb exercise={e} />
              <span className="min-w-0 flex-1">{body}</span>
              {on && (
                <span className="text-accent" aria-hidden="true">
                  ✓
                </span>
              )}
            </button>
            {star}
            {onInfo !== undefined && (
              <button
                type="button"
                aria-label={t("howTo.open", { name })}
                onClick={() => {
                  onInfo(e);
                }}
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center text-muted"
              >
                <InfoIcon className="h-5 w-5" />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
  return (
    <>
      {list}
      <BackToTop pendingJump={pendingJump} virtualizer={virtualizer} />
    </>
  );
}
