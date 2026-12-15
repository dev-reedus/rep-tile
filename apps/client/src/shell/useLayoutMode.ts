import { useSyncExternalStore } from "react";
import { DESKTOP_QUERY, TABLET_QUERY, type LayoutMode } from "./layout.ts";

function subscribe(onChange: () => void): () => void {
  const queries = [TABLET_QUERY, DESKTOP_QUERY].map((q) =>
    window.matchMedia(q),
  );
  for (const q of queries) q.addEventListener("change", onChange);
  return () => {
    for (const q of queries) q.removeEventListener("change", onChange);
  };
}

function snapshot(): LayoutMode {
  if (window.matchMedia(DESKTOP_QUERY).matches) return "desktop";
  if (window.matchMedia(TABLET_QUERY).matches) return "tablet";
  return "phone";
}

/** The current layout mode, following viewport changes. */
export function useLayoutMode(): LayoutMode {
  return useSyncExternalStore(subscribe, snapshot);
}
