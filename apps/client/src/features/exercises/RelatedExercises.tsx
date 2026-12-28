import {
  canonicalId,
  CATALOG_BY_ID,
  exerciseFamily,
  type CatalogExercise,
} from "@reptile/exercise-data";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ExerciseThumb } from "../../components/ExerciseMedia.tsx";
import type { Language } from "../../i18n/language.ts";

// Prefer similar setups within a reviewed family. Names, clips and muscles
// alone never create a relationship.
export function relatedExercises(id: string, lang: Language) {
  const current = CATALOG_BY_ID.get(canonicalId(id));
  const family = exerciseFamily(id);
  if (!current || !family) return [];
  const words = new Set(current.names.en.toLowerCase().split(" "));
  const score = (e: CatalogExercise) => {
    return (
      (e.tracking === current.tracking ? 5 : 0) +
      (e.equipment === current.equipment ? 2 : 0) +
      e.primary.filter((m) => current.primary.includes(m)).length * 2 +
      e.names.en
        .toLowerCase()
        .split(" ")
        .filter((word) => words.has(word)).length
    );
  };
  return family.ids
    .flatMap((key) => {
      const e = CATALOG_BY_ID.get(key);
      return e && key !== current.id ? [e] : [];
    })
    .sort(
      (a, b) =>
        score(b) - score(a) || a.names[lang].localeCompare(b.names[lang], lang),
    );
}

// Include a different equipment option when the preferred station is busy.
export function suggestedAlternatives(
  id: string,
  lang: Language,
  limit: number,
  available?: ReadonlyMap<string, unknown>,
) {
  const options = relatedExercises(id, lang).filter(
    (e) => !available || available.has(e.id),
  );
  const equipment = CATALOG_BY_ID.get(canonicalId(id))?.equipment;
  const top = options.slice(0, limit);
  const other = options.find((e) => e.equipment !== equipment);
  if (other && top.length > 1 && top.every((e) => e.equipment === equipment))
    top[top.length - 1] = other;
  return top;
}

export function RelatedExercises({ id, lang }: { id: string; lang: Language }) {
  const { t } = useTranslation();
  const items = suggestedAlternatives(id, lang, 5);
  if (!items.length) return null;
  return (
    <section className="rounded-2xl bg-surface p-3">
      <h2 className="mb-1 font-semibold">{t("media.suggestions")}</h2>
      {items.map((e) => (
        <Link
          key={e.id}
          to="/exercises/$exerciseId"
          params={{ exerciseId: e.id }}
          className="flex min-h-12 items-center gap-3 border-t border-border py-2"
        >
          <ExerciseThumb
            exercise={{
              id: e.id,
              primary_muscles: e.primary,
              secondary_muscles: e.secondary,
            }}
          />
          <span className="min-w-0 flex-1">{e.names[lang]}</span>
          <span className="text-xl text-muted" aria-hidden="true">
            ›
          </span>
        </Link>
      ))}
    </section>
  );
}
