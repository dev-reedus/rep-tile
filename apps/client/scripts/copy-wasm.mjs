/* global process */
// Copies sql.js's wasm into public/assets, where jeep-sqlite loads it from.
// Served from our build, never a CDN. The wasm must match the sql.js JS that
// jeep-sqlite bundles (1.11.0 for jeep-sqlite 2.8.0), so the version is
// pinned as our own devDependency rather than taken from jeep-sqlite's range.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const wasm = join(dirname(require.resolve("sql.js")), "sql-wasm.wasm");
const outDir = join(here, "..", "public", "assets");
mkdirSync(outDir, { recursive: true });
copyFileSync(wasm, join(outDir, "sql-wasm.wasm"));
process.stdout.write(`copied ${wasm} -> public/assets/sql-wasm.wasm\n`);
