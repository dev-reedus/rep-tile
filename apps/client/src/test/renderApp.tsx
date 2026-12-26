import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import type { DbContext } from "../db/context.ts";
import { DbProvider } from "../db/react/DbProvider.tsx";
import { testContext } from "../db/test/helpers.ts";
import en from "../i18n/en.json";
import type { Files } from "../platform/files.ts";
import type { Haptics } from "../platform/haptics.ts";
import type { KeepAwake } from "../platform/keepAwake.ts";
import type { Notifications } from "../platform/notifications.ts";
import {
  PlatformProvider,
  silentPlatform,
} from "../platform/PlatformContext.tsx";
import type { Sound } from "../platform/sound.ts";
import { createAppRouter } from "../router.tsx";
import { stubViewport } from "./viewport.ts";

/** Renders the whole routed app at `url` with a fresh (or given) DB. */
export async function renderApp(
  url: string,
  opts: {
    width?: number;
    ctx?: DbContext;
    keepAwake?: KeepAwake;
    notifications?: Notifications;
    haptics?: Haptics;
    sound?: Sound;
    files?: Files;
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
    <PlatformProvider
      value={{
        keepAwake,
        liveRest: silentPlatform.liveRest,
        notifications: opts.notifications ?? silentPlatform.notifications,
        haptics: opts.haptics ?? silentPlatform.haptics,
        sound: opts.sound ?? silentPlatform.sound,
        files: opts.files ?? silentPlatform.files,
      }}
    >
      <DbProvider ctx={ctx}>
        <RouterProvider router={router} />
      </DbProvider>
    </PlatformProvider>,
  );
  await screen.findByRole("navigation", { name: en.nav.label });
  return { router, ctx };
}
