import type { WeightUnit } from "@reptile/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useDbAction, useDbQuery } from "../../db/react/hooks.ts";
import { getSetting, setSetting } from "../../db/settings.ts";
import { resolveLanguage, type Language } from "../../i18n/language.ts";
import { isThemeSetting, type ThemeSetting } from "../../theme/theme.ts";

// Language names are shown in their own language, never translated.
const LANGUAGE_NAMES: Record<Language, string> = {
  en: "English",
  it: "Italiano",
};
const THEMES: ThemeSetting[] = ["dark", "light", "system"];
const UNITS: WeightUnit[] = ["kg", "lb"];

function Choice({
  name,
  checked,
  label,
  onChange,
}: {
  name: string;
  checked: boolean;
  label: ReactNode;
  onChange: () => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 has-[:checked]:bg-bg">
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onChange}
        className="h-5 w-5 accent-[var(--rt-accent)]"
      />
      <span>{label}</span>
    </label>
  );
}

export function SettingsPage() {
  const { t } = useTranslation();
  const action = useDbAction();
  const language = useDbQuery((ctx) => getSetting(ctx, "language"), []);
  const theme = useDbQuery((ctx) => getSetting(ctx, "theme"), []);
  const unit = useDbQuery((ctx) => getSetting(ctx, "weight_unit"), []);
  if (language.loading || theme.loading || unit.loading) return null;
  const currentUnit: WeightUnit = unit.data === "lb" ? "lb" : "kg";

  const currentLanguage = resolveLanguage(language.data, navigator.languages);
  const currentTheme: ThemeSetting = isThemeSetting(theme.data)
    ? theme.data
    : "dark";

  return (
    <div className="flex flex-col gap-6 p-4">
      <h1 className="text-2xl font-bold">{t("settings.title")}</h1>
      <fieldset className="rounded-2xl bg-surface p-2">
        <legend className="px-3 pt-2 text-sm font-semibold text-muted">
          {t("settings.language")}
        </legend>
        {(Object.keys(LANGUAGE_NAMES) as Language[]).map((lang) => (
          <Choice
            key={lang}
            name="language"
            checked={currentLanguage === lang}
            label={<span lang={lang}>{LANGUAGE_NAMES[lang]}</span>}
            onChange={() => {
              action.run((ctx) => setSetting(ctx, "language", lang));
            }}
          />
        ))}
      </fieldset>
      <fieldset className="rounded-2xl bg-surface p-2">
        <legend className="px-3 pt-2 text-sm font-semibold text-muted">
          {t("settings.unitsTitle")}
        </legend>
        {UNITS.map((u) => (
          <Choice
            key={u}
            name="units"
            checked={currentUnit === u}
            label={t(`settings.units.${u}`)}
            onChange={() => {
              action.run((ctx) => setSetting(ctx, "weight_unit", u));
            }}
          />
        ))}
      </fieldset>
      <fieldset className="rounded-2xl bg-surface p-2">
        <legend className="px-3 pt-2 text-sm font-semibold text-muted">
          {t("settings.theme")}
        </legend>
        {THEMES.map((th) => (
          <Choice
            key={th}
            name="theme"
            checked={currentTheme === th}
            label={t(`settings.themes.${th}`)}
            onChange={() => {
              action.run((ctx) => setSetting(ctx, "theme", th));
            }}
          />
        ))}
      </fieldset>
    </div>
  );
}
