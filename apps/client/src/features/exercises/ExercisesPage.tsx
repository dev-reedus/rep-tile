import {
  EquipmentSchema,
  MuscleSchema,
  type Equipment,
  type Muscle,
} from "@reptile/shared";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { isLanguage } from "../../i18n/language.ts";
import { ExerciseList } from "./ExerciseList.tsx";
import { FilterChips } from "./FilterChips.tsx";
import { filterExercises } from "./search.ts";
import { useExercises } from "./useExercises.ts";

/** The exercise library: searchable, read-only for now. */
export function ExercisesPage() {
  const { t, i18n } = useTranslation();
  const lang = isLanguage(i18n.language) ? i18n.language : "en";
  const { data } = useExercises();
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const results = useMemo(
    () => filterExercises(data ?? [], { query, muscle, equipment }, lang),
    [data, query, muscle, equipment, lang],
  );

  return (
    <div className="flex flex-col gap-3 p-4">
      <h1 className="text-2xl font-bold">{t("exercises.title")}</h1>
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
      <FilterChips
        label={t("picker.muscle")}
        options={MuscleSchema.options}
        labelOf={(m) => t(`muscles.${m}`)}
        selected={muscle === null ? [] : [muscle]}
        onToggle={(m) => {
          setMuscle((cur) => (cur === m ? null : m));
        }}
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
        <p className="text-muted">{t("picker.noResults")}</p>
      )}
      <div className="rounded-2xl bg-surface">
        <ExerciseList
          exercises={results}
          lang={lang}
          label={t("exercises.title")}
        />
      </div>
    </div>
  );
}
