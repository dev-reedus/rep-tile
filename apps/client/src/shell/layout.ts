export type LayoutMode = "phone" | "tablet" | "desktop";

/** Breakpoints: < 640 phone, 640–1023 tablet, ≥ 1024 desktop (Tailwind sm/lg). */
export function layoutModeFor(width: number): LayoutMode {
  if (width < 640) return "phone";
  if (width < 1024) return "tablet";
  return "desktop";
}

export const TABLET_QUERY = "(min-width: 640px)";
export const DESKTOP_QUERY = "(min-width: 1024px)";
