import { createContext, useContext } from "react";

/**
 * The element that scrolls around a long list (the page's main, the picker's
 * body). Held in state through a callback ref (`ref={setElement}`): a plain
 * ref is attached after the list's own layout effects run.
 */
const ScrollParent = createContext<HTMLElement | null>(null);

export const ScrollParentProvider = ScrollParent.Provider;

export function useScrollParent(): HTMLElement | null {
  return useContext(ScrollParent);
}
