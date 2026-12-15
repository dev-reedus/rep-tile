import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { RouterProvider } from "@tanstack/react-router";
import { defaultBootDeps } from "./boot/defaultDeps.ts";
import { defaultPlatform } from "./platform/defaultPlatform.ts";
import { PlatformProvider } from "./platform/PlatformContext.tsx";
import { createAppRouter } from "./router.tsx";
import "./styles.css";

const root = document.getElementById("root");
if (root === null) throw new Error("Missing #root element");
const bootDeps = defaultBootDeps();
const router = createAppRouter();
createRoot(root).render(
  <StrictMode>
    <PlatformProvider value={defaultPlatform()}>
      <App bootDeps={bootDeps}>
        <RouterProvider router={router} />
      </App>
    </PlatformProvider>
  </StrictMode>,
);
