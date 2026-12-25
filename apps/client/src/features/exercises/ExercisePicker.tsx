import { ExerciseSearch, type ListJump } from "./ListNavigation.tsx";
import { useShortcuts, type View } from "./Shortcuts.tsx";
import { EmptyMessage } from "../../components/EmptyState.tsx";
import { ScrollParentProvider } from "../../components/ScrollParent.tsx";
import {
  EquipmentSchema,
  type Equipment,
  type Exercise,
  type Muscle,
} from "@reptile/shared";
import { useRef, useMemo, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { isLanguage } from "../../i18n/language.ts";
import { useBackHandler } from "../../platform/backHandlers.ts";
import { CustomExerciseForm } from "./CustomExerciseForm.tsx";
import { ExerciseList } from "./ExerciseList.tsx";
import { MuscleFilter } from "./BodyPicker.tsx";
import { FilterChips } from "./FilterChips.tsx";
import { HowToSheet } from "./HowToSheet.tsx";
import { filterExercises } from "./search.ts";
import { useExercises } from "./useExercises.ts";

/** Sheet over the workout surface (whole screen on phones, the panel on desktop) to pick one or more exercises (in tap order) or create a custom one. */
export function ExercisePicker({
  replaceId,
  onAdd,
  onClose,
}: {
  replaceId?: string;
  onAdd: (exerciseIds: string[]) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = isLanguage(i18n.language) ? i18n.language : "en";
  const jump = useRef<ListJump>(null);
  const { data } = useExercises();
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [howTo, setHowTo] = useState<Exercise | null>(null);
  const [scroller, setScroller] = useState<HTMLElement | null>(null);
  // Android Back: out of the custom form first, then the picker.
  useBackHandler(() => {
    if (creating) setCreating(false);
    else onClose();
  });

  const [view, setView] = useState<View>("all");
  const { pool: all, compare, stars } = useShortcuts(data, view);
  const pool = useMemo(
    () => (replaceId ? all.filter((e) => e.id !== replaceId) : all),
    [all, replaceId],
  );
  const results = useMemo(
    () => filterExercises(pool, { query, muscle, equipment }, lang, compare),
    [pool, query, muscle, equipment, lang, compare],
  );

  // Offer to create only when the name itself matches nothing (not when a
  // chip hides the match), so it doesn't invite duplicates.
  const nameMatches = useMemo(
    () =>
      filterExercises(
        data ?? [],
        { query, muscle: null, equipment: null },
        lang,
      ).length,
    [data, query, lang],
  );

  const toggle = (e: Exercise) => {
    setSelected((s) =>
      s.includes(e.id)
        ? s.filter((x) => x !== e.id)
        : replaceId
          ? [e.id]
          : [...s, e.id],
    );
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && !e.defaultPrevented) {
      e.preventDefault();
      if (creating) setCreating(false);
      else onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="picker-title"
      onKeyDown={onKeyDown}
      className="panel-enter absolute inset-0 z-50 flex flex-col bg-bg pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
    >
      <header className="flex items-center gap-2 border-b border-border px-2 py-1">
        <button
          type="button"
          aria-label={t("picker.close")}
          onClick={onClose}
          className="flex h-11 w-11 items-center justify-center rounded-full text-2xl"
        >
          <span aria-hidden="true">×</span>
        </button>
        <h2 id="picker-title" className="flex-1 text-lg font-semibold">
          {t(replaceId ? "log.swap" : "picker.title")}
        </h2>
        {!creating && (
          <button
            type="button"
            aria-label={t("custom.title")}
            title={t("custom.title")}
            onClick={() => {
              setCreating(true);
            }}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl text-accent"
          >
            <span aria-hidden="true">+</span>
          </button>
        )}
      </header>

      {creating ? (
        <CustomExerciseForm
          initialName={query.trim()}
          onCancel={() => {
            setCreating(false);
          }}
          onSaved={(e) => {
            setCreating(false);
            setQuery("");
            setView("all");
            setEquipment(null);
            setMuscle(null);
            toggle(e);
          }}
        />
      ) : (
        <>
          <div className="p-3">
            <ExerciseSearch
              query={query}
              onQuery={setQuery}
              view={view}
              onView={setView}
              exercises={results}
              lang={lang}
              jump={jump}
              autoFocus
            />
          </div>
          <div ref={setScroller} className="min-h-0 flex-1 overflow-y-auto">
            <div className="flex flex-col gap-2 px-3 pb-3">
              <MuscleFilter
                muscle={muscle}
                onChange={setMuscle}
                countFor={(m) =>
                  filterExercises(pool, { query, muscle: m, equipment }, lang)
                    .length
                }
              />
              <FilterChips
                label={t("picker.equipment")}
                options={EquipmentSchema.options}
                labelOf={(q) => t(`equipment.${q}`)}
                selected={equipment === null ? [] : [equipment]}
                onToggle={(q) => {
                  setEquipment((cur) => (cur === q ? null : q));
                }}
              />
            </div>
            <ScrollParentProvider value={scroller}>
              {results.length === 0 && data !== undefined && (
                <div className="px-4">
                  <EmptyMessage pose="search">
                    {t(
                      view !== "all" && pool.length === 0
                        ? view === "favorites"
                          ? "shortcuts.noFavorites"
                          : "shortcuts.noHistory"
                        : "picker.noResults",
                    )}
                  </EmptyMessage>
                </div>
              )}
              <ExerciseList
                jump={jump}
                stars={stars}
                exercises={results}
                lang={lang}
                onSelect={toggle}
                onInfo={setHowTo}
                selectedIds={selected}
              />
            </ScrollParentProvider>
            {howTo !== null && (
              <HowToSheet
                exercise={howTo}
                lang={lang}
                onClose={() => {
                  setHowTo(null);
                }}
              />
            )}
            {query.trim() !== "" && nameMatches === 0 && (
              <button
                type="button"
                onClick={() => {
                  setCreating(true);
                }}
                className="min-h-11 w-full px-4 text-left font-medium text-accent"
              >
                {t("picker.create", { name: query.trim() })}
              </button>
            )}
          </div>
          <div className="border-t border-border p-3">
            {replaceId && (
              <p className="mb-2 text-sm text-muted">{t("log.swapHint")}</p>
            )}
            <button
              type="button"
              disabled={selected.length === 0}
              onClick={() => {
                onAdd(selected);
              }}
              className="action action-primary w-full disabled:opacity-40"
            >
              {replaceId
                ? t("log.swap")
                : t("picker.add", { count: selected.length })}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
