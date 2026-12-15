import type { ReactNode } from "react";
import { Nav } from "./Nav.tsx";
import { useLayoutMode } from "./useLayoutMode.ts";

/**
 * Phone: content above a bottom tab bar. Tablet/desktop: sidebar plus a
 * centered content column. `surface` (the active workout) is placed by its
 * own component; the shell only reserves where it goes.
 */
export function AppShell({
  children,
  surface,
}: {
  children: ReactNode;
  surface?: ReactNode;
}) {
  const mode = useLayoutMode();
  if (mode === "phone") {
    return (
      <div className="flex h-dvh flex-col">
        <main className="relative flex-1 overflow-y-auto">{children}</main>
        {surface}
        <Nav placement="bottom" />
      </div>
    );
  }
  return (
    <div className="flex h-dvh">
      <Nav placement="side" />
      <div className="relative flex min-w-0 flex-1 flex-col">
        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-2xl">{children}</div>
        </main>
        {mode === "tablet" && surface}
      </div>
      {mode === "desktop" && surface}
    </div>
  );
}
