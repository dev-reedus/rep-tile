import i18next, { type i18n } from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en.json";
import it from "./it.json";
import type { Language } from "./language.ts";

export async function initI18n(lang: Language): Promise<i18n> {
  if (!i18next.isInitialized) {
    await i18next.use(initReactI18next).init({
      resources: { en: { translation: en }, it: { translation: it } },
      lng: lang,
      fallbackLng: "en",
      interpolation: { escapeValue: false },
    });
  } else {
    await i18next.changeLanguage(lang);
  }
  document.documentElement.lang = lang;
  return i18next;
}

export async function setLanguage(lang: Language): Promise<void> {
  await i18next.changeLanguage(lang);
  document.documentElement.lang = lang;
}
