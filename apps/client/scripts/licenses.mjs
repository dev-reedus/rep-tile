/* global process */
// Writes src/features/about/licenses.json: every package the app ships, with
// its license text, for the Open-source licenses screen. Sources:
//  - pnpm's production tree (the JS bundle and the Capacitor plugins);
//  - packages bundled from devDependencies (SHIPPED_FROM_DEV);
//  - native libraries the plugins pull in (scripts/native-licenses.json).
// Rerun after any dependency change. With --check it writes nothing and exits
// 1 when the file is out of date (a test runs it).
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const client = join(here, "..");
const repo = join(client, "..", "..");
const target = join(client, "src", "features", "about", "licenses.json");
const require = createRequire(join(client, "package.json"));

/** License chosen for dual-licensed packages, shown as "X (chosen from …)". */
const CHOSEN = { jszip: "MIT" };

/** Code-unit order: identical on every machine, whatever its locale. */
const byCode = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Bundled from devDependencies, at the version that ships: vite-plugin-pwa
 * injects Workbox's service-worker modules; the sql.js wasm is our pinned
 * devDependency (the one in jeep-sqlite's tree is not what loads).
 */
function shippedFromDev() {
  const version = (req, name) =>
    JSON.parse(readFileSync(req.resolve(`${name}/package.json`), "utf8"))
      .version;
  const workboxBuild = createRequire(
    require.resolve("vite-plugin-pwa/package.json"),
  );
  const wb = createRequire(workboxBuild.resolve("workbox-build/package.json"));
  return {
    "sql.js": version(require, "sql.js"),
    "workbox-core": version(wb, "workbox-core"),
    "workbox-precaching": version(wb, "workbox-precaching"),
    "workbox-routing": version(wb, "workbox-routing"),
    "workbox-strategies": version(wb, "workbox-strategies"),
  };
}

const lf = (text) => (text === null ? null : text.replace(/\r\n?/g, "\n"));

/** The first file (not folder) in `dir` whose name starts with a prefix. */
function fileStarting(dir, prefixes) {
  const name = readdirSync(dir)
    .sort(byCode)
    .find(
      (f) =>
        prefixes.some((p) => f.toUpperCase().startsWith(p)) &&
        statSync(join(dir, f)).isFile(),
    );
  return name === undefined ? null : lf(readFileSync(join(dir, name), "utf8"));
}

/** A README's "License" section, for packages without a license file. */
function readmeLicense(dir) {
  const readme = fileStarting(dir, ["README"]);
  const m = readme?.match(
    /^(#+)\s*licen[cs]e\s*\n([\s\S]*?)(?=^#{1,6}\s|(?![\s\S]))/im,
  );
  const text = m?.[2]?.trim();
  return text === undefined || text === "" ? null : `${text}\n`;
}

function report(prod) {
  return JSON.parse(
    execFileSync(
      "pnpm",
      ["licenses", "list", "--json", ...(prod ? ["--prod"] : [])],
      {
        cwd: client,
        encoding: "utf8",
        shell: process.platform === "win32",
        maxBuffer: 64 * 1024 * 1024,
      },
    ),
  );
}

/** Entries for `wanted(name, version)` packages of a pnpm license report. */
function entriesOf(rep, wanted) {
  const out = [];
  for (const [license, packages] of Object.entries(rep)) {
    for (const p of packages) {
      p.versions.forEach((version, i) => {
        if (!wanted(p.name, version)) return;
        const dir = p.paths[i] ?? p.paths[0];
        // Platform-specific binaries (build tools pulled in by Stencil) are
        // never shipped, and differ per machine.
        const manifest = JSON.parse(
          readFileSync(join(dir, "package.json"), "utf8"),
        );
        if (manifest.os !== undefined) return;
        out.push({
          name: p.name,
          version,
          license:
            p.name in CHOSEN
              ? `${CHOSEN[p.name]} (chosen from ${license.replace(/^\((.*)\)$/, "$1")})`
              : license,
          author: p.author ?? null,
          homepage: p.homepage ?? null,
          text: fileStarting(dir, ["LICEN", "COPYING"]) ?? readmeLicense(dir),
          notice: fileStarting(dir, ["NOTICE"]),
        });
      });
    }
  }
  return out;
}

function build() {
  const dev = shippedFromDev();
  const prod = entriesOf(
    report(true),
    (name) =>
      !name.startsWith("@reptile/") &&
      !name.startsWith("@types/") &&
      !(name in dev),
  );
  const fromDev = entriesOf(report(false), (name, v) => dev[name] === v);
  const native = JSON.parse(
    readFileSync(join(here, "native-licenses.json"), "utf8"),
  ).map((e) => {
    // `covers` is for the test only.
    const copy = { ...e };
    delete copy.covers;
    return copy;
  });

  const seen = new Set();
  const entries = [...prod, ...fromDev, ...native]
    .filter((e) => {
      const id = `${e.name}@${e.version}`;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .sort((a, b) => byCode(a.name, b.name) || byCode(a.version, b.version));

  const own = JSON.parse(readFileSync(join(client, "package.json"), "utf8"));
  const out = [
    {
      name: "RepTile",
      version: own.version,
      license: "MIT",
      author: "George Caliment",
      homepage: "https://github.com/dev-reedus/rep-tile",
      text: lf(readFileSync(join(repo, "LICENSE"), "utf8")),
      notice: lf(readFileSync(join(client, "THIRD_PARTY_NOTICES.md"), "utf8")),
    },
    ...entries,
  ];
  return `${JSON.stringify(out, null, 2)}\n`;
}

const json = build();
if (process.argv.includes("--check")) {
  if (readFileSync(target, "utf8") !== json) {
    process.stderr.write(
      "licenses.json is out of date: run pnpm --filter @reptile/client gen:licenses\n",
    );
    process.exit(1);
  }
} else {
  writeFileSync(target, json);
  process.stdout.write(`${JSON.parse(json).length} entries → ${target}\n`);
}
