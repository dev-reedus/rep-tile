import { useSyncExternalStore } from "react";
import type { Pwa } from "./registerPwa.ts";
import { UpdateBanner } from "./UpdateBanner.tsx";

export function PwaUpdatePrompt({ pwa }: { pwa: Pwa }) {
  const needRefresh = useSyncExternalStore(
    pwa.needRefresh.subscribe,
    pwa.needRefresh.get,
  );
  return (
    <UpdateBanner
      needRefresh={needRefresh}
      onReload={() => void pwa.update()}
    />
  );
}
