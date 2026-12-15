import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { RouterProvider } from "@tanstack/react-router";
import { defaultBootDeps } from "./boot/defaultDeps.ts";
import { createAppRouter } from "./router.tsx";
import "./styles.css";

const root = document.getElementById("root");
if (root === null) throw new Error("Missing #root element");
const bootDeps = defaultBootDeps();
const router = createAppRouter();
createRoot(root).render(
  <StrictMode>
    <App bootDeps={bootDeps}>
      <RouterProvider router={router} />
    </App>
  </StrictMode>,
);
