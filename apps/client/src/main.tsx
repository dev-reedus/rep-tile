import { hostedMedia, mediaStore, mediaFor } from "./sync/media.ts";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { App as CapApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { RouterProvider } from "@tanstack/react-router";
import { registerSW } from "virtual:pwa-register";
import { defaultBootDeps } from "./boot/defaultDeps.ts";
import { installBackButton } from "./platform/backButton.ts";
import { handleBack } from "./platform/backHandlers.ts";
import { defaultPlatform } from "./platform/defaultPlatform.ts";
import { PlatformProvider } from "./platform/PlatformContext.tsx";
import { CATALOG, OFFICIAL, isLoggable } from "@reptile/exercise-data";
import { mediaUrl } from "./components/ExerciseMedia.tsx";
import {
  browserMediaDeps,
  idleThumbnailBatch,
  prefetchStills,
  pruneMediaCaches,
} from "./platform/prefetchStills.ts";
import { PwaUpdatePrompt } from "./pwa/PwaUpdatePrompt.tsx";
import { registerPwa } from "./pwa/registerPwa.ts";
import { createAppRouter } from "./router.tsx";
import "./styles.css";

const root = document.getElementById("root");
if (root === null) throw new Error("Missing #root element");
const bootDeps = defaultBootDeps();
const router = createAppRouter();
installBackButton({
  native: Capacitor.isNativePlatform(),
  addListener: (event, fn) => void CapApp.addListener(event, fn),
  back: () => {
    router.history.back();
  },
  exit: () => void CapApp.exitApp(),
  handle: handleBack,
});
const pwa = registerPwa({
  native: Capacitor.isNativePlatform(),
  register: registerSW,
});
createRoot(root).render(
  <StrictMode>
    <PlatformProvider value={defaultPlatform()}>
      <App
        bootDeps={bootDeps}
        native={Capacitor.isNativePlatform()}
        onReload={() => {
          // A waiting service worker only takes over through update().
          if (pwa?.needRefresh.get() === true) void pwa.update();
          else window.location.reload();
        }}
      >
        <RouterProvider router={router} />
      </App>
      {pwa !== null && <PwaUpdatePrompt pwa={pwa} />}
    </PlatformProvider>
  </StrictMode>,
);

// A failed refresh must never prune an offline installation's media.
let timer: number | undefined;
function scheduleImages() {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    const release = mediaStore.snapshot();
    if (hostedMedia && !release) return;
    if (release && navigator.onLine) {
      const lang = document.documentElement.lang === "it" ? "it" : "en";
      void mediaStore.guidance(release, lang).catch(() => undefined);
    }
    const deps = browserMediaDeps(Capacitor.isNativePlatform());
    const clips = CATALOG.filter((e) => isLoggable(e.tracking)).flatMap(
      (e) => mediaFor(e.id, release) ?? [],
    );
    const keep = new Set(
      clips.flatMap((media) => [mediaUrl(media.still), mediaUrl(media.video)]),
    );
    const official = hostedMedia || OFFICIAL;
    void pruneMediaCaches(keep, deps)
      .catch(() => undefined)
      .then(() =>
        prefetchStills(
          clips.map((media) => mediaUrl(media.still)),
          deps,
          official
            ? undefined
            : async () =>
                (await import("virtual:exercise-still-packs")).default,
          official
            ? async () =>
                mediaStore.snapshot() === release &&
                (await idleThumbnailBatch())
            : undefined,
        ),
      )
      .then(() => window.dispatchEvent(new Event("reptile:thumbnails")))
      .catch(() => undefined);
  }, 3000);
}
if (hostedMedia) {
  mediaStore.subscribe(scheduleImages);
  const refresh = () => {
    void mediaStore.refresh();
  };
  refresh();
  window.addEventListener("online", refresh);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refresh();
  });
  window.setInterval(
    () => {
      if (!document.hidden) refresh();
    },
    30 * 60 * 1000,
  );
} else window.addEventListener("load", scheduleImages);
