/* global process */
// Writes src/features/about/licenses.json: every package the app ships (pnpm's
// production tree, so the Capacitor plugins in the native apps count too)
// with its license text, for the Open-source licenses screen. Rerun after any
// dependency change; a test fails while the list is stale.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const client = join(here, "..");
const repo = join(client, "..", "..");

/** The first file in `dir` whose name starts with one of `prefixes`, or null. */
function fileStarting(dir, prefixes) {
  const name = readdirSync(dir)
    .sort()
    .find((f) => prefixes.some((p) => f.toUpperCase().startsWith(p)));
  return name === undefined ? null : readFileSync(join(dir, name), "utf8");
}

const report = JSON.parse(
  execFileSync("pnpm", ["licenses", "list", "--prod", "--json"], {
    cwd: client,
    encoding: "utf8",
  }),
);

const seen = new Set();
const entries = [];
for (const [license, packages] of Object.entries(report)) {
  for (const p of packages) {
    if (p.name.startsWith("@reptile/")) continue;
    p.versions.forEach((version, i) => {
      const id = `${p.name}@${version}`;
      if (seen.has(id)) return;
      seen.add(id);
      const dir = p.paths[i] ?? p.paths[0];
      // Platform-specific binaries (build tools pulled in by Stencil) are
      // never shipped, and differ per machine: leave them out.
      const manifest = JSON.parse(
        readFileSync(join(dir, "package.json"), "utf8"),
      );
      if (manifest.os !== undefined) return;
      entries.push({
        name: p.name,
        version,
        license,
        author: p.author ?? null,
        homepage: p.homepage ?? null,
        text: fileStarting(dir, ["LICEN", "COPYING"]),
        notice: fileStarting(dir, ["NOTICE"]),
      });
    });
  }
}
entries.sort(
  (a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version),
);

const own = JSON.parse(readFileSync(join(client, "package.json"), "utf8"));
const out = [
  {
    name: "RepTile",
    version: own.version,
    license: "MIT",
    author: "George Caliment",
    homepage: "https://github.com/dev-reedus/rep-tile",
    text: readFileSync(join(repo, "LICENSE"), "utf8"),
    notice: readFileSync(join(client, "THIRD_PARTY_NOTICES.md"), "utf8"),
  },
  ...entries,
];
const target = join(client, "src", "features", "about", "licenses.json");
writeFileSync(target, `${JSON.stringify(out, null, 2)}\n`);
process.stdout.write(`${out.length} entries → ${target}\n`);
