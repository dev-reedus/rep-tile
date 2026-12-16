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
    expect(names, FIX).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    const ids = entries.map((e) => `${e.name}@${e.version}`);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("every entry has a license and either its text or a homepage", () => {
    expect(entries.length, FIX).toBeGreaterThan(1);
    for (const e of entries) {
      expect(e.license.trim(), e.name).not.toBe("");
      expect(e.text !== null || e.homepage !== null, e.name).toBe(true);
    }
  });
});
