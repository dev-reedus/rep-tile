import type { ReactNode } from "react";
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
}: {
  children: ReactNode;
  surface?: ReactNode;
  bar?: ReactNode;
}) {
  const mode = useLayoutMode();
  if (mode === "phone") {
    return (
      <div className="flex h-dvh flex-col">
        <main className="relative flex-1 overflow-y-auto pt-[env(safe-area-inset-top)]">
          {children}
        </main>
        {bar}
        <Nav placement="bottom" />
        {surface}
      </div>
    );
  }
  return (
    <div className="flex h-dvh">
      <Nav placement="side" />
      <div className="relative flex min-w-0 flex-1 flex-col">
        <main className="relative flex-1 overflow-y-auto pt-[env(safe-area-inset-top)]">
          <div className="mx-auto max-w-2xl">{children}</div>
        </main>
        {bar}
        {mode === "tablet" && surface}
      </div>
      {mode === "desktop" && surface}
    </div>
  );
}
