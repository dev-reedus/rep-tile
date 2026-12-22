import type { Virtualizer } from "@tanstack/react-virtual";
import { ViewSelect, type View } from "./Shortcuts.tsx";
import { useEffect, useMemo, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import type { Exercise } from "@reptile/shared";
import { Popup } from "../../components/Popup.tsx";
import { useScrollParent } from "../../components/ScrollParent.tsx";
import type { Language } from "../../i18n/language.ts";
import { exerciseDisplayName } from "./names.ts";
import { normalizeForSearch } from "./search.ts";

export type ListJump = (index: number) => void;

type SearchProps = {
  query: string;
  onQuery: (query: string) => void;
  view: View;
  onView: (view: View) => void;
  autoFocus?: boolean;
  exercises: readonly Exercise[];
  lang: Language;
  jump: RefObject<ListJump | null>;
};

export function ExerciseSearch({
  query,
  onQuery,
  view,
  onView,
  autoFocus,
  ...list
}: SearchProps) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-2">
      <input
        type="search"
        autoFocus={autoFocus}
        aria-label={t("picker.search")}
        placeholder={t("exercises.search")}
        value={query}
        onChange={(event) => {
          onQuery(event.target.value);
        }}
        className="min-h-12 min-w-0 flex-[1_1_7rem] rounded-full bg-raised px-4 placeholder:text-muted"
      />
      <div className="flex min-w-0 gap-2">
        <ViewSelect view={view} onChange={onView} />
        {!query.trim() && (view === "all" || view === "favorites") && (
          <AlphabetJump {...list} />
        )}
      </div>
    </div>
  );
}

function AlphabetJump({
  exercises,
  lang,
  jump,
}: {
  exercises: readonly Exercise[];
  lang: Language;
  jump: RefObject<ListJump | null>;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const letters = useMemo(() => {
    const first = new Map<string, number>();
    exercises.forEach((exercise, index) => {
      const name = normalizeForSearch(exerciseDisplayName(exercise, lang));
      const initial = name[0]?.toUpperCase();
      const key = initial && /^[A-Z]$/.test(initial) ? initial : "#";
      if (!first.has(key)) first.set(key, index);
    });
    return first;
  }, [exercises, lang]);
  if (letters.size < 2) return null;
  return (
    <>
      <button
        type="button"
        aria-label={t("exercises.jump")}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="flex min-h-12 min-w-[48px] shrink-0 items-center justify-center rounded-full bg-raised px-2 text-sm font-semibold text-accent"
        onClick={() => {
          setOpen(true);
        }}
      >
        A–Z
      </button>
      {open && (
        <Popup
          label={t("exercises.jump")}
          onClose={() => {
            setOpen(false);
          }}
        >
          <div className="p-2">
            <h2 className="section-title mb-3">{t("exercises.jump")}</h2>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(3rem,1fr))] gap-2">
              {[...letters].map(([letter, index]) => (
                <button
                  type="button"
                  key={letter}
                  className="min-h-12 rounded-2xl bg-raised text-lg font-semibold text-accent hover:bg-accent/10"
                  onClick={() => {
                    setOpen(false);
                    jump.current?.(index);
                  }}
                >
                  {letter}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="action action-tonal mt-3 w-full"
              onClick={() => {
                setOpen(false);
              }}
            >
              {t("common.cancel")}
            </button>
          </div>
        </Popup>
      )}
    </>
  );
}

export function BackToTop({
  pendingJump,
  virtualizer,
}: {
  virtualizer: Pick<Virtualizer<HTMLElement, Element>, "scrollDirection">;
  pendingJump: RefObject<number | null>;
}) {
  const { t } = useTranslation();
  const scroller = useScrollParent();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!scroller) return;
    let last = scroller.scrollTop;
    function update() {
      if (!scroller) return;
      const top = scroller.scrollTop;
      if (top <= scroller.clientHeight || pendingJump.current !== null) {
        setVisible(false);
        last = top;
        return;
      }
      // Measuring rows above the viewport can move scrollTop in the opposite
      // direction. The virtualizer accounts for these corrections.
      const direction = virtualizer.scrollDirection;
      if (direction === null || Math.abs(top - last) < 8) return;
      setVisible(direction === "backward");
      last = top;
    }
    scroller.addEventListener("scroll", update, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", update);
    };
  }, [scroller, pendingJump, virtualizer]);
  if (!visible || !scroller) return null;
  return (
    <div className="pointer-events-none sticky bottom-[calc(1rem+var(--dock-clearance,0px))] z-10 flex h-0 justify-center">
      <button
        type="button"
        aria-label={t("exercises.top")}
        className="pointer-events-auto absolute bottom-0 flex size-[48px] items-center justify-center rounded-2xl bg-accent text-on-accent shadow-lg motion-safe:animate-[content-enter_130ms_ease-out]"
        onClick={() => {
          const smooth =
            window.matchMedia("(prefers-reduced-motion: no-preference)")
              .matches && scroller.scrollTop < scroller.clientHeight * 5;
          scroller.scrollTo({
            top: 0,
            behavior: smooth ? "smooth" : "instant",
          });
          if (!smooth) setVisible(false);
        }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-6"
        >
          <path d="M12 20V5m-7 7 7-7 7 7" />
        </svg>
      </button>
    </div>
  );
}
