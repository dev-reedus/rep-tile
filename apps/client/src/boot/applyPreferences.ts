import type { DbContext } from "../db/context.ts";
import { getSetting } from "../db/settings.ts";
import { setLanguage } from "../i18n/i18n.ts";
import { resolveLanguage } from "../i18n/language.ts";
import { applyTheme, resolveTheme } from "../theme/theme.ts";

export function prefersDark(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

/** Applies the stored language and theme (or their defaults). */
export async function applyPreferences(ctx: DbContext): Promise<void> {
  const [language, theme] = await Promise.all([
    getSetting(ctx, "language"),
    getSetting(ctx, "theme"),
  ]);
  await setLanguage(resolveLanguage(language, navigator.languages));
  applyTheme(resolveTheme(theme, prefersDark()), document.documentElement);
}
