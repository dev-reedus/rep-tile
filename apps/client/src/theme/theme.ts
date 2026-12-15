export type ThemeSetting = "dark" | "light" | "system";
export type Theme = "dark" | "light";

export function isThemeSetting(value: unknown): value is ThemeSetting {
  return value === "dark" || value === "light" || value === "system";
}

/** Dark unless the setting says light, or system on a light device. */
export function resolveTheme(setting: unknown, prefersDark: boolean): Theme {
  if (setting === "light") return "light";
  if (setting === "system") return prefersDark ? "dark" : "light";
  return "dark";
}

export function applyTheme(theme: Theme, root: HTMLElement): void {
  root.classList.toggle("dark", theme === "dark");
  root.classList.toggle("light", theme === "light");
  root.style.colorScheme = theme;
}
