import { useEffect } from "react";
import { prefersDark } from "../boot/applyPreferences.ts";
import { useDbQuery } from "../db/react/hooks.ts";
import { getSetting } from "../db/settings.ts";
import { setLanguage } from "../i18n/i18n.ts";
import { resolveLanguage } from "../i18n/language.ts";
import { applyTheme, resolveTheme } from "../theme/theme.ts";

/** Keeps <html> theme and the UI language in step with the stored settings. */
export function useAppearanceSync(): void {
  const language = useDbQuery((ctx) => getSetting(ctx, "language"), []);
  const theme = useDbQuery((ctx) => getSetting(ctx, "theme"), []);

  useEffect(() => {
    if (language.loading) return;
    void setLanguage(resolveLanguage(language.data, navigator.languages));
  }, [language.loading, language.data]);

  useEffect(() => {
    if (theme.loading) return;
    const apply = () => {
      applyTheme(
        resolveTheme(theme.data, prefersDark()),
        document.documentElement,
      );
    };
    apply();
    if (theme.data !== "system" || typeof window.matchMedia !== "function")
      return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => {
      mq.removeEventListener("change", apply);
    };
  }, [theme.loading, theme.data]);
}
