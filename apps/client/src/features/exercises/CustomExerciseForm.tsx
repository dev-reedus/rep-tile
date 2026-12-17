import {
  EquipmentSchema,
  MuscleSchema,
  type Equipment,
  type Exercise,
  type Muscle,
} from "@reptile/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { MuscleMap } from "../../components/MuscleMap.tsx";
import { useDbAction } from "../../db/react/hooks.ts";
import { insertRow } from "../../db/repository.ts";
import { FilterChips } from "./FilterChips.tsx";

const toggle = <T,>(list: readonly T[], v: T): T[] =>
  list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

export function CustomExerciseForm({
  initialName,
  onSaved,
  onCancel,
}: {
  initialName: string;
  onSaved: (exercise: Exercise) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const action = useDbAction();
  const [name, setName] = useState(initialName);
  const [equipment, setEquipment] = useState<Equipment | "">("");
  const [primary, setPrimary] = useState<Muscle[]>([]);
  const [secondary, setSecondary] = useState<Muscle[]>([]);
  const valid = name.trim() !== "" && equipment !== "" && primary.length > 0;

  const save = () => {
    if (!valid) return;
    action.run(
      (ctx) =>
        insertRow(ctx, "exercises", {
          name: name.trim(),
          aliases: [],
          equipment,
          primary_muscles: primary,
          secondary_muscles: secondary.filter((m) => !primary.includes(m)),
          is_custom: true,
          default_rest_sec: 120,
          unit_override: null,
          image_key: null,
          source: "user",
          bar_weight_value: null,
          bar_weight_unit: null,
        }),
      onSaved,
    );
  };

  return (
    <form
      aria-label={t("custom.title")}
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto p-4 [&>*]:shrink-0"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <h3 className="text-lg font-semibold">{t("custom.title")}</h3>
      <label className="flex flex-col gap-1">
        <span className="text-sm text-muted">{t("custom.name")}</span>
        <input
          autoFocus
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
          className="min-h-11 min-w-0 rounded-xl border border-border bg-bg px-3"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm text-muted">{t("custom.equipment")}</span>
        <select
          value={equipment}
          onChange={(e) => {
            const v = EquipmentSchema.safeParse(e.target.value);
            setEquipment(v.success ? v.data : "");
          }}
          className="min-h-11 min-w-0 rounded-xl border border-border bg-bg px-3"
        >
          <option value="">{t("custom.choose")}</option>
          {EquipmentSchema.options.map((q) => (
            <option key={q} value={q}>
              {t(`equipment.${q}`)}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-col gap-1">
        <span className="text-sm text-muted" aria-hidden="true">
          {t("custom.primary")}
        </span>
        <FilterChips
          label={t("custom.primary")}
          options={MuscleSchema.options}
          labelOf={(m) => t(`muscles.${m}`)}
          selected={primary}
          onToggle={(m) => {
            setPrimary((l) => toggle(l, m));
          }}
        />
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-sm text-muted" aria-hidden="true">
          {t("custom.secondary")}
        </span>
        <FilterChips
          label={t("custom.secondary")}
          options={MuscleSchema.options.filter((m) => !primary.includes(m))}
          labelOf={(m) => t(`muscles.${m}`)}
          selected={secondary}
          onToggle={(m) => {
            setSecondary((l) => toggle(l, m));
          }}
        />
      </div>
      <MuscleMap
        primary={primary}
        secondary={secondary}
        emptyLabel={t("custom.mapEmpty")}
        on="bg"
        className="mx-auto w-[200px] max-w-full shrink-0"
      />
      <div className="mt-auto flex flex-wrap justify-end gap-3">
        <button
          type="button"
          className="min-h-11 rounded-xl px-4"
          onClick={onCancel}
        >
          {t("common.cancel")}
        </button>
        <button
          type="submit"
          disabled={!valid || action.pending}
          className="min-h-11 rounded-xl bg-accent px-4 font-semibold text-bg disabled:opacity-40"
        >
          {t("custom.save")}
        </button>
      </div>
    </form>
  );
}
