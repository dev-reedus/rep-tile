import { ExerciseSearch, type ListJump } from "./ListNavigation.tsx";
import { emptyViewKey, useShortcuts, type View } from "./Shortcuts.tsx";
import { EmptyMessage } from "../../components/EmptyState.tsx";
import { EquipmentSchema, type Equipment, type Muscle } from "@reptile/shared";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useRef, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Popup } from "../../components/Popup.tsx";
import { CustomExerciseForm } from "./CustomExerciseForm.tsx";
import { isLanguage } from "../../i18n/language.ts";
import { ExerciseList } from "./ExerciseList.tsx";
import { MuscleFilter } from "./BodyPicker.tsx";
import { FilterChips } from "./FilterChips.tsx";
import { filterExercises } from "./search.ts";
import { useExercises } from "./useExercises.ts";

const NO_MUSCLES: readonly Muscle[] = [];

/** Search the library or create a custom exercise without starting a workout. */
export function ExercisesPage() {
  const { t, i18n } = useTranslation();
  const lang = isLanguage(i18n.language) ? i18n.language : "en";
  const jump = useRef<ListJump>(null);
  const [stickyHeader, setStickyHeader] = useState<HTMLDivElement | null>(null);
  const { data } = useExercises();
  const [creating, setCreating] = useState(false);
  // Filters live in the URL: coming back from an exercise restores them
  // (and ExerciseList the scroll position).
  const search = useSearch({ from: "/exercises" });
  const navigate = useNavigate({ from: "/exercises" });
  const muscles = search.muscle ?? NO_MUSCLES;
  const equipment = search.equipment ?? null;
  const [query, setQueryState] = useState(search.q ?? "");
  const setFilters = (next: {
    q?: string;
    muscle?: readonly Muscle[];
    equipment?: Equipment | null;
  }) => {
    void navigate({
      search: (s) => {
        const merged = { ...s, ...next };
        return {
          ...s,
          q: merged.q === "" ? undefined : merged.q,
          muscle: merged.muscle?.length ? [...merged.muscle] : undefined,
          equipment: merged.equipment ?? undefined,
        };
      },
      replace: true,
    });
  };
  const setQuery = (q: string) => {
    setQueryState(q);
    setFilters({ q });
  };
  const setMuscles = (muscle: readonly Muscle[]) => {
    setFilters({ muscle });
  };
  const view = search.view ?? "all";
  const setView = (v: View) => {
    void navigate({
      search: (s) => ({ ...s, view: v === "all" ? undefined : v }),
      replace: true,
    });
  };
  const { pool, compare, stars, usage } = useShortcuts(data, view, true);
  const results = useMemo(
    () => filterExercises(pool, { query, muscles, equipment }, lang, compare),
    [pool, query, muscles, equipment, lang, compare],
  );

  return (
    <div className="flex flex-col gap-3 p-4 @3xl/page:gap-5 @3xl/page:p-8">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="page-title">{t("exercises.title")}</h1>
        <button
          type="button"
          className="action action-primary items-center gap-1.5"
          onClick={() => {
            setCreating(true);
          }}
        >
          <span aria-hidden="true" className="text-xl">
            +
          </span>
          {t("custom.title")}
        </button>
      </header>
      {creating && (
        <Popup
          label={t("custom.title")}
          onClose={() => {
            setCreating(false);
          }}
        >
          <CustomExerciseForm
            initialName={query.trim()}
            onCancel={() => {
              setCreating(false);
            }}
            onSaved={(exercise) => {
              setQueryState(exercise.name);
              setFilters({ q: exercise.name, muscle: [], equipment: null });
              setCreating(false);
            }}
          />
        </Popup>
      )}
      <div
        ref={setStickyHeader}
        className="sticky top-[env(safe-area-inset-top)] z-20 -my-2 bg-bg py-2"
      >
        <ExerciseSearch
          query={query}
          onQuery={setQuery}
          view={view}
          onView={setView}
          exercises={results}
          lang={lang}
          jump={jump}
        />
      </div>
      <MuscleFilter
        muscles={muscles}
        onChange={setMuscles}
        countFor={(picked) =>
          filterExercises(pool, { query, muscles: picked, equipment }, lang)
            .length
        }
      />
      <FilterChips
        label={t("picker.equipment")}
        options={EquipmentSchema.options}
        labelOf={(q) => t(`equipment.${q}`)}
        selected={equipment === null ? [] : [equipment]}
        onToggle={(q) => {
          setFilters({ equipment: equipment === q ? null : q });
        }}
      />
      {data !== undefined && results.length === 0 && (
        <EmptyMessage pose="search">
          {t(
            view !== "all" && pool.length === 0
              ? emptyViewKey(view)
              : "picker.noResults",
          )}
        </EmptyMessage>
      )}
      <div className="rounded-[var(--rt-card-radius)] bg-surface @3xl/page:bg-transparent">
        <ExerciseList
          jump={jump}
          stickyHeader={stickyHeader}
          stars={stars}
          usage={usage}
          exercises={results}
          lang={lang}
          label={t("exercises.title")}
          restoreKey="exercises"
        />
      </div>
    </div>
  );
}
