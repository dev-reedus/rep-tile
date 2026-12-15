import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import type { DbContext } from "../db/context.ts";
import { DbProvider } from "../db/react/DbProvider.tsx";
import { testContext } from "../db/test/helpers.ts";
import en from "../i18n/en.json";
import type { KeepAwake } from "../platform/keepAwake.ts";
import { PlatformProvider } from "../platform/PlatformContext.tsx";
import { createAppRouter } from "../router.tsx";
import { stubViewport } from "./viewport.ts";

/** Renders the whole routed app at `url` with a fresh (or given) DB. */
export async function renderApp(
  url: string,
  opts: {
    width?: number;
    ctx?: DbContext;
    keepAwake?: KeepAwake;
    reducedMotion?: boolean;
  } = {},
) {
  stubViewport(opts.width ?? 390, {
    ...(opts.reducedMotion === undefined
      ? {}
      : { reducedMotion: opts.reducedMotion }),
  });
  const ctx = opts.ctx ?? (await testContext());
  const router = createAppRouter({
    history: createMemoryHistory({ initialEntries: [url] }),
  });
  const keepAwake: KeepAwake = opts.keepAwake ?? {
    keepAwake: () => Promise.resolve(),
    allowSleep: () => Promise.resolve(),
  };
  render(
    <PlatformProvider value={{ keepAwake }}>
      <DbProvider ctx={ctx}>
        <RouterProvider router={router} />
      </DbProvider>
    </PlatformProvider>,
  );
  await screen.findByRole("navigation", { name: en.nav.label });
  return { router, ctx };
}
