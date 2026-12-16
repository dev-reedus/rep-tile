import type { WeightUnit } from "@reptile/shared";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Switch } from "../../components/Switch.tsx";
import { useDbAction, useDbQuery } from "../../db/react/hooks.ts";
import { DataSettings } from "../data/DataSettings.tsx";
import { CreditsSheet } from "./CreditsSheet.tsx";
import { PlateSettings } from "../plates/PlateSettings.tsx";
import { getSetting, setSetting } from "../../db/settings.ts";
import { usePlatform } from "../../platform/PlatformContext.tsx";
import { getRestFeedback } from "../rest/restStore.ts";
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

type AlertNote = "none" | "notificationsOff" | "exactOff";

/** What the system lets rest alerts do; checked again on return to the app. */
function useAlertNote(): AlertNote {
  const { notifications } = usePlatform();
  const [note, setNote] = useState<AlertNote>("none");
  useEffect(() => {
    let live = true;
    const check = async () => {
      const permission = await notifications.permission();
      let next: AlertNote = "none";
      if (permission === "denied") next = "notificationsOff";
      else if (
        permission === "granted" &&
        !(await notifications.exactAllowed())
      )
        next = "exactOff";
      if (live) setNote(next);
    };
    void check();
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [notifications]);
  return note;
}

function RestSettings() {
  const { t } = useTranslation();
  const action = useDbAction();
  const { notifications } = usePlatform();
  const feedback = useDbQuery((ctx) => getRestFeedback(ctx), []);
  const note = useAlertNote();
  if (feedback.data === undefined) return null;
  const { vibration, sound } = feedback.data;
  return (
    <fieldset className="rounded-2xl bg-surface p-2">
      <legend className="px-3 pt-2 text-sm font-semibold text-muted">
        {t("settings.rest.title")}
      </legend>
      <Switch
        label={t("settings.rest.vibration")}
        checked={vibration}
        onChange={(next) => {
          action.run((ctx) => setSetting(ctx, "rest_vibration", next));
        }}
      />
      <Switch
        label={t("settings.rest.sound")}
        checked={sound}
        onChange={(next) => {
          action.run((ctx) => setSetting(ctx, "rest_sound", next));
        }}
      />
      {note === "notificationsOff" && (
        <p className="px-3 py-2 text-sm text-muted">
          {t("settings.rest.notificationsOff")}
        </p>
      )}
      {note === "exactOff" && (
        <div className="flex flex-col gap-2 px-3 py-2">
          <p className="text-sm text-muted">{t("settings.rest.exactOff")}</p>
          <button
            type="button"
            className="min-h-11 self-start rounded-xl border border-border px-4 font-medium text-accent"
            onClick={() => {
              void notifications.openExactSettings();
            }}
          >
            {t("rest.exact.open")}
          </button>
        </div>
      )}
    </fieldset>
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
      <PlateSettings />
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
      <RestSettings />
      <DataSettings />
      <AboutSettings />
    </div>
  );
}

function AboutSettings() {
  const { t } = useTranslation();
  const [credits, setCredits] = useState(false);
  return (
    <fieldset className="rounded-2xl bg-surface p-2">
      <legend className="px-3 pt-2 text-sm font-semibold text-muted">
        {t("credits.about")}
      </legend>
      <button
        type="button"
        onClick={() => {
          setCredits(true);
        }}
        className="min-h-11 w-full rounded-xl px-3 text-left font-medium"
      >
        {t("credits.open")}
      </button>
      {credits && (
        <CreditsSheet
          onClose={() => {
            setCredits(false);
          }}
        />
      )}
    </fieldset>
  );
}
