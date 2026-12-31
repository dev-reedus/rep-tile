import { Select } from "../../components/Select.tsx";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Popup } from "../../components/Popup.tsx";
import { isLanguage } from "../../i18n/language.ts";
import { exerciseDisplayName } from "../exercises/names.ts";
import { filterExercises } from "../exercises/search.ts";
import { compatible, type CsvPlan, type CsvPreview } from "./importCsv.ts";

const control = "min-h-11 rounded-xl bg-bg px-3 text-left";
export function CsvPreviewSheet({
  preview,
  close,
  confirm,
}: {
  preview: CsvPreview;
  close: () => void;
  confirm: (plan: CsvPlan) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = isLanguage(i18n.language) ? i18n.language : "en";
  const { diary, workouts, sets, exercises, timezone } = preview;
  const [mapping, setMapping] = useState(preview.matches);
  const [editing, edit] = useState<string | null>(null);
  const [lastEdited, setLastEdited] = useState<string | null>(null);
  const [query, search] = useState("");
  const [unit, setUnit] = useState<string>(diary.unit ?? "");
  const [distance, setDistance] = useState<string>(diary.distanceUnit ?? "");
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const names = [...sets.keys()].sort(
    (a, b) => Number(preview.matches.has(a)) - Number(preview.matches.has(b)),
  );
  const needsDistance = names.some(
    (n) =>
      mapping.get(n) !== "skip" &&
      sets.get(n)?.some((s) => s.distance && !s.distanceUnit),
  );
  const needsWeight = names.some(
    (n) =>
      mapping.get(n) !== "skip" &&
      sets.get(n)?.some((s) => s.weight && !s.unit),
  );
  const mapped = names.filter(
    (name) => mapping.has(name) && mapping.get(name) !== "skip",
  );
  const selected = workouts.filter((w) =>
    [...w.exercises.keys()].some(
      (n) => mapping.has(n) && mapping.get(n) !== "skip",
    ),
  );
  const total = mapped.reduce((sum, n) => sum + (sets.get(n)?.length ?? 0), 0);
  const submitUnit = unit === "lb" ? "lb" : "kg";
  const blocked =
    !total ||
    mapping.size !== names.length ||
    (needsWeight && !unit) ||
    (needsDistance && !distance);
  const title = t("csvImport.title", { source: diary.source });
  function choose(name: string, id: string) {
    setMapping(new Map(mapping).set(name, id));
    edit(null);
    search("");
  }
  if (editing !== null) {
    const group = sets.get(editing) ?? [];
    const options = filterExercises(
      exercises,
      { query, muscles: [], equipment: null },
      lang,
    ).filter((e) => group.every((s) => compatible(e.id, s)));
    return (
      <Popup
        size="form"
        key="match"
        label={editing}
        onClose={() => {
          edit(null);
          search("");
        }}
      >
        <div className="flex flex-col gap-2 p-4 [overflow-wrap:anywhere]">
          <h2 className="text-xl font-bold">{editing}</h2>
          <input
            data-autofocus
            type="search"
            className={control}
            placeholder={t("picker.search")}
            aria-label={t("picker.search")}
            value={query}
            onChange={(e) => {
              search(e.target.value);
            }}
          />
          <div className="flex flex-wrap gap-2">
            <button
              className="action action-tonal"
              type="button"
              onClick={() => {
                edit(null);
                search("");
              }}
            >
              {t("data.cancel")}
            </button>
            <button
              className="action action-tonal"
              type="button"
              onClick={() => {
                choose(editing, "skip");
              }}
            >
              {t("csvImport.skip")}
            </button>
          </div>
          {!options.length && <p>{t("csvImport.noMatch")}</p>}
          {options.slice(0, 40).map((e) => (
            <button
              key={e.id}
              className={control}
              type="button"
              onClick={() => {
                choose(editing, e.id);
              }}
            >
              {exerciseDisplayName(e, lang)}
            </button>
          ))}
          {options.length > 40 && <p>{t("csvImport.refine")}</p>}
        </div>
      </Popup>
    );
  }
  return (
    <Popup key="preview" label={title} onClose={close} size="document">
      <div className="flex flex-col gap-3 p-4 [overflow-wrap:anywhere]">
        <h2 className="text-xl font-bold">{title}</h2>
        <p>
          {t("csvImport.summary", {
            workouts: workouts.length,
            duplicates: diary.workouts.length - workouts.length,
            zone: timezone,
          })}
        </p>
        {diary.invalid.length > 0 && (
          <p role="alert" className="text-danger">
            {t("csvImport.invalid", {
              number: diary.invalid.length,
              rows: diary.invalid.slice(0, 10).join(", "),
            })}
          </p>
        )}
        {diary.ignored > 0 && (
          <p>{t("csvImport.ignored", { number: diary.ignored })}</p>
        )}
        {diary.hasRpe && <p>{t("csvImport.unsupported")}</p>}
        {workouts.length > 0 && (
          <>
            <details className="rounded-xl bg-bg px-3">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold">
                {t("csvImport.review")}
              </summary>
              <ul className="space-y-2 pb-3 text-sm">
                {workouts.slice(0, 20).map((w) => (
                  <li key={w.start}>
                    <time dateTime={w.start}>{w.day}</time> · {w.title} ·{" "}
                    {[...w.exercises.keys()].join(", ")}
                  </li>
                ))}
              </ul>
            </details>
            {needsWeight && (
              <div className="flex flex-wrap items-center gap-2">
                <span aria-hidden="true">{t("csvImport.weight")}</span>
                <Select
                  label={t("csvImport.weight")}
                  placeholder={t("csvImport.choose")}
                  className={control}
                  value={unit}
                  options={["kg", "lb"].map((u) => ({ value: u, label: u }))}
                  onChange={setUnit}
                />
              </div>
            )}
            {needsDistance && (
              <div className="flex flex-wrap items-center gap-2">
                <span aria-hidden="true">{t("csvImport.distance")}</span>
                <Select
                  label={t("csvImport.distance")}
                  placeholder={t("csvImport.choose")}
                  className={control}
                  value={distance}
                  options={["m", "km", "mi"].map((u) => ({
                    value: u,
                    label: u,
                  }))}
                  onChange={setDistance}
                />
              </div>
            )}
            <p>{t("csvImport.help")}</p>
            {names.map((name) => {
              const id = mapping.get(name);
              const ex = byId.get(id ?? "");
              return (
                <button
                  type="button"
                  key={name}
                  data-autofocus={lastEdited === name ? true : undefined}
                  className={
                    control +
                    " flex flex-wrap items-center justify-between gap-x-3 py-2"
                  }
                  onClick={() => {
                    setLastEdited(name);
                    edit(name);
                  }}
                >
                  <span>{name}</span>
                  <span className="font-semibold text-accent">
                    {ex
                      ? exerciseDisplayName(ex, lang)
                      : t(
                          id === "skip"
                            ? "csvImport.skipped"
                            : "csvImport.match",
                        )}
                  </span>
                </button>
              );
            })}
            <p className="text-sm text-muted">{t("csvImport.safety")}</p>
            <button
              type="button"
              className="action action-primary disabled:opacity-50"
              disabled={blocked}
              onClick={() => {
                confirm({
                  workouts: selected,
                  mapping,
                  timezone,
                  unit: submitUnit,
                  distanceUnit:
                    distance === "km" || distance === "mi" ? distance : "m",
                });
              }}
            >
              {t("csvImport.confirm", {
                workouts: selected.length,
                sets: total,
              })}
            </button>
          </>
        )}
        <button type="button" className="action action-tonal" onClick={close}>
          {t("data.cancel")}
        </button>
      </div>
    </Popup>
  );
}
