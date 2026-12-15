import { createContext } from "react";
import type { DbContext } from "../context.ts";

export const DbReactContext = createContext<DbContext | null>(null);
