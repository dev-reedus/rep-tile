/* global process */
// Copies sql.js's wasm (the copy jeep-sqlite resolves) into public/assets,
// where jeep-sqlite loads it from. Served from our build, never a CDN.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const fromJeep = createRequire(
  createRequire(import.meta.url).resolve("jeep-sqlite/package.json"),
);
const wasm = join(dirname(fromJeep.resolve("sql.js")), "sql-wasm.wasm");
const outDir = join(here, "..", "public", "assets");
mkdirSync(outDir, { recursive: true });
copyFileSync(wasm, join(outDir, "sql-wasm.wasm"));
process.stdout.write(`copied ${wasm} -> public/assets/sql-wasm.wasm\n`);
