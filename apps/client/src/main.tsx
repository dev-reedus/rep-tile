import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { Capacitor } from "@capacitor/core";
import { RouterProvider } from "@tanstack/react-router";
import { registerSW } from "virtual:pwa-register";
import { defaultBootDeps } from "./boot/defaultDeps.ts";
import { defaultPlatform } from "./platform/defaultPlatform.ts";
import { PlatformProvider } from "./platform/PlatformContext.tsx";
import { PwaUpdatePrompt } from "./pwa/PwaUpdatePrompt.tsx";
import { registerPwa } from "./pwa/registerPwa.ts";
import { createAppRouter } from "./router.tsx";
import "./styles.css";

const root = document.getElementById("root");
if (root === null) throw new Error("Missing #root element");
const bootDeps = defaultBootDeps();
const router = createAppRouter();
const pwa = registerPwa({
  native: Capacitor.isNativePlatform(),
  register: registerSW,
});
createRoot(root).render(
  <StrictMode>
    <PlatformProvider value={defaultPlatform()}>
      <App
        bootDeps={bootDeps}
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
