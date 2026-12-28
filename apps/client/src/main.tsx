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

// Once the app has settled, drop media from earlier catalogs, then download
// every visible exercise's still for offline lists (web only; on-screen ones
// already load through <img>).
window.addEventListener("load", () => {
  setTimeout(() => {
    const deps = browserMediaDeps(Capacitor.isNativePlatform());
    const keep = new Set(
      CATALOG.flatMap((e) =>
        e.media ? [mediaUrl(e.media.still), mediaUrl(e.media.video)] : [],
      ),
    );
    void pruneMediaCaches(keep, deps)
      .catch(() => undefined)
      .then(() =>
        prefetchStills(
          CATALOG.filter((e) => isLoggable(e.tracking)).flatMap((e) =>
            e.media ? [mediaUrl(e.media.still)] : [],
          ),
          deps,
          OFFICIAL
            ? undefined
            : async () =>
                (await import("virtual:exercise-still-packs")).default,
          OFFICIAL ? idleThumbnailBatch : undefined,
        ),
      )
      .then(() => window.dispatchEvent(new Event("reptile:thumbnails")))
      .catch(() => undefined);
  }, 3000);
});
