import { vi } from "vitest";

/** Stubs window.matchMedia for (min-width: Npx), (prefers-color-scheme: dark) and (prefers-reduced-motion: reduce) queries. */
export function stubViewport(
  width: number,
  opts: { dark?: boolean; reducedMotion?: boolean } = {},
): void {
  vi.stubGlobal("matchMedia", (query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const matches =
      min !== null
        ? width >= Number(min[1])
        : query.includes("prefers-color-scheme: dark")
          ? (opts.dark ?? true)
          : query.includes("prefers-reduced-motion: reduce")
            ? (opts.reducedMotion ?? false)
            : false;
    return {
      matches,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    } as unknown as MediaQueryList;
  });
}
