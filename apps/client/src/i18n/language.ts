export const LANGUAGES = ["en", "it"] as const;
export type Language = (typeof LANGUAGES)[number];

export function isLanguage(value: unknown): value is Language {
  return value === "en" || value === "it";
}

/** Stored setting first; else the device's first language if it's Italian; else English. */
export function resolveLanguage(
  setting: unknown,
  deviceLanguages: readonly string[],
): Language {
  if (isLanguage(setting)) return setting;
  const first = deviceLanguages[0]?.toLowerCase() ?? "";
  return first === "it" || first.startsWith("it-") ? "it" : "en";
}
