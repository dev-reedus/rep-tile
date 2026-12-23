import { useState, type ReactNode } from "react";
import { ScrollParentProvider } from "../components/ScrollParent.tsx";
import { useTabSwipe } from "./useTabSwipe.ts";
import { Nav } from "./Nav.tsx";
import { useLayoutMode } from "./useLayoutMode.ts";

/**
 * Phone: content, minimized bar, bottom tab bar; the open surface covers all.
 * Tablet: sidebar + content; the surface covers the content area.
 * Desktop: sidebar + content + the surface as a right-hand column.
 */
export function AppShell({
  children,
  surface,
  bar,
  overlay,
}: {
  children: ReactNode;
  surface?: ReactNode;
  bar?: ReactNode;
  /** Pinned to the bottom of the content area (the page undo message). */
  overlay?: ReactNode;
}) {
  const mode = useLayoutMode();
  const [scroller, setScroller] = useState<HTMLElement | null>(null);
  const swipe = useTabSwipe();
  // Keep the page mounted when resizing across the phone breakpoint so
  // open dialogs and in-progress edits survive a layout change.
  const phone = mode === "phone";
  return (
    <div className="flex h-dvh">
      {!phone && <Nav placement="side" />}
      <div
        className={`relative flex min-w-0 flex-1 flex-col ${phone ? "phone-shell" : ""}`}
        data-minimized={phone ? !!bar : undefined}
      >
        <main
          ref={setScroller}
          className="relative flex-1 overflow-y-auto pt-[env(safe-area-inset-top)]"
        >
          <ScrollParentProvider value={scroller}>
            <div
              className={`flex min-h-full flex-col ${phone ? "pb-[var(--dock-clearance)]" : ""}`}
            >
              <div
                className={
                  mode === "desktop"
                    ? "page-content @container/page mx-auto w-full max-w-6xl flex-1"
                    : phone
                      ? "page-content flex-1"
                      : "page-content mx-auto w-full max-w-2xl flex-1"
                }
                {...(phone ? swipe : {})}
              >
                {children}
              </div>
              {overlay}
            </div>
          </ScrollParentProvider>
        </main>
        {phone && bar ? (
          <div className="absolute inset-x-0 bottom-[var(--dock-space)] z-20">
            {bar}
          </div>
        ) : (
          bar
        )}
        {phone && <Nav placement="bottom" />}
        {mode !== "desktop" && surface}
      </div>
      {mode === "desktop" && surface}
    </div>
  );
}
