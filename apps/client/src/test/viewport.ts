import { vi } from "vitest";

/** Stubs window.matchMedia for (min-width: Npx) and (prefers-color-scheme: dark) queries. */
export function stubViewport(
  width: number,
  opts: { dark?: boolean } = {},
): void {
  vi.stubGlobal("matchMedia", (query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const matches =
      min !== null
        ? width >= Number(min[1])
        : query.includes("prefers-color-scheme: dark")
          ? (opts.dark ?? true)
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
