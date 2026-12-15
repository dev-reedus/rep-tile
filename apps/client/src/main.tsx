import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { defaultBootDeps } from "./boot/defaultDeps.ts";
import "./styles.css";

const root = document.getElementById("root");
if (root === null) throw new Error("Missing #root element");
const bootDeps = defaultBootDeps();
createRoot(root).render(
  <StrictMode>
    <App bootDeps={bootDeps}>
      <p>RepTile</p>
    </App>
  </StrictMode>,
);
