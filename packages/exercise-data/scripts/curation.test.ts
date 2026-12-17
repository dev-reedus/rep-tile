import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildCatalog, type Curation, type Source } from "./mapping.ts";

// The pre-dataset library: each entry's dataset twin (null when none) keeps
// its slug, names and aliases so routines, tests and searches keep working.
type OldSeed = {
  slug: string;
  twin: string | null;
  names: { en: string; it: string };
  aliases: { en: string[]; it: string[] };
  primary: string[];
  secondary: string[];
  rest: number;
};

const read = (url: URL): unknown => JSON.parse(readFileSync(url, "utf8"));
const curationUrl = new URL("../curation/exercises.json", import.meta.url);
const old = read(
  new URL("./fixtures/old-seed.json", import.meta.url),
) as OldSeed[];
const dataset = process.env.REPTILE_DATASET;

describe("curation", () => {
  it("exists", () => {
    expect(existsSync(curationUrl)).toBe(true);
  });

  const curation = (): Curation => read(curationUrl) as Curation;

  it("has clean names in both languages", () => {
    for (const [id, c] of Object.entries(curation())) {
      if (c.mergeInto !== undefined) continue;
      expect(c.en, id).toMatch(/^[A-Z0-9]/);
      expect(c.en, id).not.toMatch(/\((male|female)\)| v\. ?\d|\bpov\b|в|_/i);
      expect(c.it.trim(), id).not.toBe("");
    }
  });

  it("gives every exercise a distinct name in each language", () => {
    const kept = Object.values(curation()).filter(
      (c) => c.mergeInto === undefined,
    );
    for (const lang of ["en", "it"] as const) {
      const names = kept.map((c) => c[lang].toLowerCase());
      expect(new Set(names).size, lang).toBe(names.length);
    }
  });

  it("keeps every old slug, name and alias on its twin, once", () => {
    const c = curation();
    for (const o of old) {
      const holders = Object.entries(c).filter(([, e]) => e.slug === o.slug);
      if (o.twin === null) {
        expect(holders, o.slug).toHaveLength(0);
        continue;
      }
      expect(
        holders.map(([id]) => id),
        o.slug,
      ).toEqual([o.twin]);
      const twin = c[o.twin];
      expect(twin?.en).toBe(o.names.en);
      expect(twin?.it).toBe(o.names.it);
      expect(twin?.aliases).toEqual(o.aliases);
      // Hand-curated muscles and rest beat the dataset's coarser ones.
      expect(twin?.primary, o.slug).toEqual(o.primary);
      expect(twin?.secondary, o.slug).toEqual(o.secondary);
      expect(twin?.rest, o.slug).toBe(o.rest);
      expect(twin?.mergeInto).toBeUndefined();
    }
  });

  it.skipIf(dataset === undefined)("builds against the dataset", () => {
    const sources = read(new URL(`file://${String(dataset)}`)) as Source[];
    expect(() => buildCatalog(sources, curation())).not.toThrow();
  });
});
