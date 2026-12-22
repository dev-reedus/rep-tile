import { createContext, useContext, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useUndo } from "../features/workout/useUndo.tsx";

type Offer = (message: string, undo: () => void) => void;

const PageUndoContext = createContext<{ offer: Offer; toast: ReactNode }>({
  offer: () => undefined,
  toast: null,
});

/**
 * One undo message for the pages (outside the workout surface, which has its
 * own), so it survives navigation: e.g. "Push deleted" after leaving the
 * routine editor.
 */
export function PageUndoProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const undo = useUndo(t("log.undoRegionPage"));
  return (
    <PageUndoContext.Provider value={undo}>{children}</PageUndoContext.Provider>
  );
}

export function usePageUndo(): Offer {
  return useContext(PageUndoContext).offer;
}

/** Where the page undo message shows: the bottom of the content area. */
export function PageUndoToast() {
  return (
    <div className="sticky bottom-[var(--dock-clearance,0px)] z-10">
      {useContext(PageUndoContext).toast}
    </div>
  );
}
