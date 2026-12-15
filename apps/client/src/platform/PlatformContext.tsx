import { createContext, useContext, type ReactNode } from "react";
import type { KeepAwake } from "./keepAwake.ts";

export type Platform = { keepAwake: KeepAwake };

const noop = () => Promise.resolve();
const PlatformContext = createContext<Platform>({
  keepAwake: { keepAwake: noop, allowSleep: noop },
});

export function PlatformProvider({
  value,
  children,
}: {
  value: Platform;
  children: ReactNode;
}) {
  return (
    <PlatformContext.Provider value={value}>
      {children}
    </PlatformContext.Provider>
  );
}

export function usePlatform(): Platform {
  return useContext(PlatformContext);
}
