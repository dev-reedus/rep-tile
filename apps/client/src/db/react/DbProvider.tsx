import type { ReactNode } from "react";
import type { DbContext } from "../context.ts";
import { DbReactContext, DbWriteErrorContext } from "./context.ts";

export function DbProvider({
  ctx,
  onWriteError = () => undefined,
  children,
}: {
  ctx: DbContext;
  onWriteError?: (error: unknown) => void;
  children: ReactNode;
}) {
  return (
    <DbReactContext.Provider value={ctx}>
      <DbWriteErrorContext.Provider value={onWriteError}>
        {children}
      </DbWriteErrorContext.Provider>
    </DbReactContext.Provider>
  );
}
