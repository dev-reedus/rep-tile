import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { EquipmentSchema, MuscleSchema } from "@reptile/shared";
import { describe, expect, it } from "vitest";
import { NAMESPACE, uuidv5 } from "../scripts/mapping.ts";
import { ATTRIBUTION } from "./attribution.ts";
import type { CatalogExercise } from "./types.ts";

const here = (p: string) => new URL(p, import.meta.url);
const json = (p: string): unknown => JSON.parse(readFileSync(here(p), "utf8"));
const LOGGABLE = new Set([
  "weight_reps",
  "bodyweight_reps",
  "assisted_reps",
  "duration",
  "distance_duration",
]);

describe("generated catalog", () => {
  const catalog = json("./generated/catalog.json") as CatalogExercise[];
  const steps = {
    en: json("./generated/instructions.en.json") as Record<string, string[]>,
    it: json("./generated/instructions.it.json") as Record<string, string[]>,
  };
  const report = json("./generated/report.json") as {
    counts: { catalog: number };
  };
  const media = new Set(readdirSync(here("../media/")));

  it("has unique, derived ids and unique slugs", () => {
    expect(new Set(catalog.map((e) => e.id)).size).toBe(catalog.length);
    expect(new Set(catalog.map((e) => e.slug)).size).toBe(catalog.length);
    for (const e of catalog)
      if (e.media)
        expect(e.id).toBe(uuidv5(NAMESPACE, "gymvisual:" + e.media.mediaId));
  });

  it("has valid names, equipment and muscles", () => {
    for (const e of catalog) {
      expect(e.names.en.trim(), e.slug).not.toBe("");
      expect(e.names.it.trim(), e.slug).not.toBe("");
      expect(EquipmentSchema.safeParse(e.equipment).success, e.slug).toBe(true);
      expect(e.primary.length, e.slug).toBeGreaterThan(0);
      for (const m of [...e.primary, ...e.secondary])
        expect(MuscleSchema.safeParse(m).success, e.slug).toBe(true);
    }
  });

  it("references media that exists, and nothing else is in media/", () => {
    const used = new Set<string>(["NOTICE.md"]);
    for (const e of catalog) {
      if (!e.media) {
        expect(e.slug).toBe("hip-thrust");
        continue;
      }
      const { mediaId, still, video } = e.media;
      const name = new RegExp(`^${mediaId}\\.[0-9a-f]{6}\\.`);
      expect(still).toMatch(new RegExp(name.source + "webp$"));
      expect(video).toMatch(new RegExp(name.source + "mp4$"));
      expect(media.has(still), still).toBe(true);
      expect(media.has(video), video).toBe(true);
      used.add(still).add(video);
    }
    expect([...media].filter((f) => !used.has(f))).toEqual([]);
  });

  it("has content-hashed media file names", () => {
    const e = catalog[0];
    if (!e?.media) throw new Error("empty catalog");
    const bytes = readFileSync(here(`../media/${e.media.video}`));
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 6);
    expect(e.media.video).toBe(`${e.media.mediaId}.${hash}.mp4`);
  });

  it("has instructions in both languages for every visible exercise", () => {
    for (const e of catalog.filter((x) => LOGGABLE.has(x.tracking))) {
      expect(steps.en[e.id]?.length, e.slug).toBeGreaterThan(0);
      expect(steps.it[e.id]?.length, e.slug).toBeGreaterThan(0);
    }
  });

  it("matches the report and carries the notice", () => {
    expect(report.counts.catalog).toBe(catalog.length);
    expect(existsSync(here("../media/NOTICE.md"))).toBe(true);
    expect(readFileSync(here("../media/NOTICE.md"), "utf8")).toContain(
      ATTRIBUTION,
    );
  });
});
