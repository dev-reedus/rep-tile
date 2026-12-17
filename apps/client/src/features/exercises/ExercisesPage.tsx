import { EmptyMessage } from "../../components/EmptyState.tsx";
import { EquipmentSchema, type Equipment, type Muscle } from "@reptile/shared";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Popup } from "../../components/Popup.tsx";
import { CustomExerciseForm } from "./CustomExerciseForm.tsx";
import { isLanguage } from "../../i18n/language.ts";
import { ExerciseList } from "./ExerciseList.tsx";
import { MuscleFilter } from "./BodyPicker.tsx";
import { FilterChips } from "./FilterChips.tsx";
import { filterExercises } from "./search.ts";
import { useExercises } from "./useExercises.ts";

/** Search the library or create a custom exercise without starting a workout. */
export function ExercisesPage() {
  const { t, i18n } = useTranslation();
  const lang = isLanguage(i18n.language) ? i18n.language : "en";
  const { data } = useExercises();
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const results = useMemo(
    () => filterExercises(data ?? [], { query, muscle, equipment }, lang),
    [data, query, muscle, equipment, lang],
  );

  return (
    <div className="flex flex-col gap-3 p-4 @3xl/page:gap-5 @3xl/page:p-8">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t("exercises.title")}</h1>
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-accent px-3 font-semibold text-bg"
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
              setMuscle(null);
              setEquipment(null);
              setQuery(exercise.name);
              setCreating(false);
            }}
          />
        </Popup>
      )}
      <input
        type="search"
        aria-label={t("picker.search")}
        placeholder={t("picker.search")}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
        }}
        className="min-h-11 rounded-xl border border-border bg-surface px-3"
      />
      <MuscleFilter
        muscle={muscle}
        onChange={setMuscle}
        countFor={(m) =>
          filterExercises(data ?? [], { query, muscle: m, equipment }, lang)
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
      {data !== undefined && results.length === 0 && (
        <EmptyMessage pose="search">{t("picker.noResults")}</EmptyMessage>
      )}
      <div className="rounded-2xl bg-surface @3xl/page:bg-transparent">
        <ExerciseList
          exercises={results}
          lang={lang}
          label={t("exercises.title")}
        />
      </div>
    </div>
  );
}
