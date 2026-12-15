import { createContext } from "react";
import type { DbContext } from "../context.ts";

export const DbReactContext = createContext<DbContext | null>(null);

/** Called when a write from the UI fails; memory and storage may now differ. */
export const DbWriteErrorContext = createContext<(error: unknown) => void>(
  () => undefined,
);
