import { execFileSync } from "node:child_process";
import { lstatSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

const root = join(import.meta.dirname, "..");
const args = process.argv.slice(2);
const releases = args[0] === "--releases";
if (releases) args.shift();
const preview = args.length === 1 && args[0] === "--dry-run";
if (args.length && !preview) throw new Error("Usage: pnpm clean [--dry-run]");

const outputs = [
  "dist",
  "dist-official",
  "dist-official-native",
  ".e2e-dist",
  "node_modules/.vite",
  "android/app/build",
  "android/.gradle",
  "android/app/src/main/assets/public",
  "ios/App/App/public",
].map((path) => "apps/client/" + path);

// Check every path before deleting anything. A linked parent could redirect
// an otherwise safe path outside the checkout.
function directoryExists(path) {
  let directory = root;
  for (const part of path.split("/")) {
    directory = join(directory, part);
    const stat = lstatSync(directory, { throwIfNoEntry: false });
    if (!stat) return false;
    if (!stat.isDirectory())
      throw new Error("Unsafe cleanup path: " + directory);
  }
  return true;
}

function oldBinaries() {
  const base = "release-local/android";
  if (!directoryExists(base)) return [];
  const builds = [];
  for (const name of readdirSync(join(root, base))) {
    const match = /^\d+\.\d+\.\d+-(\d+)$/.exec(name);
    const path = base + "/" + name;
    if (!match || !directoryExists(path)) continue;
    const files = readdirSync(join(root, path), { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .filter(
        (file) =>
          file === "universal.apks" ||
          ["apk", "aab"].some(
            (ext) => file.toLowerCase() === `reptile-${name}.${ext}`,
          ),
      );
    const complete =
      files.some((file) => file.endsWith(".apk")) &&
      files.some((file) => file.endsWith(".aab"));
    builds.push({
      code: Number(match[1]),
      complete,
      files: files.map((file) => path + "/" + file),
    });
  }
  // An unfinished build must not displace a complete release.
  const codes = new Set(
    builds.filter((build) => build.complete).map((build) => build.code),
  );
  const cutoff = [...codes].sort((a, b) => b - a)[1];
  if (cutoff === undefined) return [];
  return builds
    .filter((build) => build.code < cutoff)
    .flatMap((build) => build.files);
}

const targets = releases ? oldBinaries() : outputs.filter(directoryExists);

if (targets.length) {
  const git = (...args) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8" });
  const ignored = new Set(
    git("check-ignore", "--no-index", "--", ...targets).split(/\r?\n/),
  );
  const protectedFiles = git(
    "ls-files",
    "--cached",
    "--others",
    "--exclude-standard",
    "--",
    ...targets,
  );
  if (protectedFiles || targets.some((path) => !ignored.has(path)))
    throw new Error("Cleanup requires ignored paths without tracked files.");
}

for (const path of targets) {
  if (!preview) rmSync(join(root, path), { recursive: !releases });
  process.stdout.write((preview ? "Would remove " : "Removed ") + path + "\n");
}
if (!targets.length) process.stdout.write("Nothing to clean.\n");
