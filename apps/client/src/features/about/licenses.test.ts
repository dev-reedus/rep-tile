import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { LicenseEntry } from "./licenses.ts";

const here = dirname(fileURLToPath(import.meta.url));
const client = join(here, "../../..");
const repo = join(client, "../..");
const file = join(here, "licenses.json");
const entries: LicenseEntry[] = existsSync(file)
  ? (JSON.parse(readFileSync(file, "utf8")) as LicenseEntry[])
  : [];
const FIX = "run pnpm --filter @reptile/client gen:licenses";

type Pkg = { version: string; dependencies?: Record<string, string> };
const readPkg = (path: string) => JSON.parse(readFileSync(path, "utf8")) as Pkg;

describe("license list", () => {
  it("RepTile comes first with the repo's MIT license", () => {
    const first = entries[0];
    expect(first?.name, FIX).toBe("RepTile");
    expect(first?.license).toBe("MIT");
    expect(first?.text).toContain("Copyright (c) 2026 George Caliment");
    expect(first?.notice).toContain("react-body-highlighter");
  });

  it("every direct production dependency is listed at its installed version", () => {
    for (const pkgPath of [
      join(client, "package.json"),
      join(repo, "packages/shared/package.json"),
    ]) {
      const require = createRequire(pkgPath);
      for (const [name, range] of Object.entries(
        readPkg(pkgPath).dependencies ?? {},
      )) {
        if (range.startsWith("workspace:")) continue;
        const installed = readPkg(
          require.resolve(`${name}/package.json`),
        ).version;
        expect(
          entries.some((e) => e.name === name && e.version === installed),
          `${name}@${installed} missing: ${FIX}`,
        ).toBe(true);
      }
    }
  });

  it("no workspace packages", () => {
    expect(entries.length, FIX).toBeGreaterThan(1);
    for (const e of entries) expect(e.name).not.toMatch(/^@reptile\//);
  });

  it("sorted by name after RepTile, no duplicates", () => {
    const names = entries.slice(1).map((e) => e.name);
    // Code-unit order: the same on every machine, whatever its locale.
    expect(names, FIX).toEqual(
      [...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
    );
    const ids = entries.map((e) => `${e.name}@${e.version}`);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("matches what the script generates now (transitive updates, removals, texts)", () => {
    expect(() =>
      execFileSync("node", [join(client, "scripts/licenses.mjs"), "--check"], {
        cwd: client,
        stdio: "pipe",
      }),
    ).not.toThrow();
  }, 30_000);

  it.each([
    "@capacitor-community/sqlite",
    "@capacitor/filesystem",
    "@capacitor/share",
  ])("lists the native libraries shipped by %s", (packageName) => {
    const require = createRequire(join(client, "package.json"));
    const plugin = dirname(require.resolve(packageName + "/package.json"));
    const gradle = readFileSync(join(plugin, "android/build.gradle"), "utf8");
    const swift = readFileSync(join(plugin, "Package.swift"), "utf8");
    const deps = [
      ...[...gradle.matchAll(/implementation ["']([^"':$]+:[^"':$]+)/g)].map(
        (m) => m[1] ?? "",
      ),
      ...[
        ...swift.matchAll(/url: "https:\/\/(github\.com\/[^"]+?)(\.git)?"/g),
      ].map((m) => m[1] ?? ""),
    ];
    const native = JSON.parse(
      readFileSync(join(client, "scripts/native-licenses.json"), "utf8"),
    ) as { name: string; covers: string[] }[];
    expect(deps.length).toBeGreaterThan(0);
    // Before cap sync, the plugin references Capacitor on GitHub. Sync
    // rewrites it to a local package. Check both against the shipped iOS entry.
    const capacitor = "github.com/ionic-team/capacitor";
    const local = swift.includes('.package(name: "capacitor-ios", path:');
    expect(local || deps.includes(capacitor)).toBe(true);
    for (const d of new Set([...deps, capacitor])) {
      const name =
        d === capacitor
          ? "@capacitor/ios"
          : d === "com.capacitorjs:core"
            ? "@capacitor/android"
            : native.find((n) => n.covers.some((c) => d.startsWith(c)))?.name;
      expect(
        name,
        `${d}: add it to scripts/native-licenses.json`,
      ).toBeDefined();
      expect(
        entries.some((e) => e.name === name),
        FIX,
      ).toBe(true);
    }
  });

  it("lists the service worker's Workbox modules and the sql.js that ships", () => {
    for (const name of [
      "workbox-precaching",
      "workbox-routing",
      "workbox-strategies",
    ])
      expect(
        entries.some((e) => e.name === name),
        `${name}: ${FIX}`,
      ).toBe(true);
    const require = createRequire(join(client, "package.json"));
    const shipped = (
      JSON.parse(
        readFileSync(require.resolve("sql.js/package.json"), "utf8"),
      ) as Pkg
    ).version;
    expect(
      entries.filter((e) => e.name === "sql.js").map((e) => e.version),
    ).toEqual([shipped]);
  });

  it("leaves out type-only packages", () => {
    for (const e of entries) expect(e.name).not.toMatch(/^@types\//);
  });

  it("texts use plain newlines", () => {
    for (const e of entries) {
      expect(e.text ?? "", e.name).not.toContain("\r");
      expect(e.notice ?? "", e.name).not.toContain("\r");
    }
  });

  it("says which license a dual-licensed package is used under", () => {
    expect(entries.find((e) => e.name === "jszip")?.license).toBe(
      "MIT (chosen from MIT OR GPL-3.0-or-later)",
    );
  });

  it("takes the license from the README when there is no license file", () => {
    expect(entries.find((e) => e.name === "isarray")?.text).toMatch(/MIT/);
  });

  it("every entry has a license and either its text or a homepage", () => {
    expect(entries.length, FIX).toBeGreaterThan(1);
    for (const e of entries) {
      expect(e.license.trim(), e.name).not.toBe("");
      expect(e.text !== null || e.homepage !== null, e.name).toBe(true);
    }
  });
});
