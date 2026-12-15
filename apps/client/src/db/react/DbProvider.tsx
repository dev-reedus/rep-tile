import type { ReactNode } from "react";
import type { DbContext } from "../context.ts";
import { DbReactContext } from "./context.ts";

export function DbProvider({
  ctx,
  children,
}: {
  ctx: DbContext;
  children: ReactNode;
}) {
  return (
    <DbReactContext.Provider value={ctx}>{children}</DbReactContext.Provider>
  );
}
