import { ExerciseSchema } from "@reptile/shared";
import { expect, it } from "vitest";
import { buildCatalog, type Clips } from "./editions.ts";
import movekit from "./generated/movekit.json" with { type: "json" };
import legacy from "./generated/catalog.json" with { type: "json" };
import variants from "./variants.json" with { type: "json" };
import stepsEn from "./generated/instructions.en.json" with { type: "json" };
import stepsIt from "./generated/instructions.it.json" with { type: "json" };
import ownSteps from "../curation/instructions.json" with { type: "json" };
import {
  CATALOG,
  CATALOG_BY_ID,
  libraryRow,
  SEEDS_BY_ID,
  timedMode,
} from "./index.ts";

it("has public steps in both languages for every exercise", () => {
  for (const [slug, { id }] of Object.entries(movekit)) {
    const en = (stepsEn as Record<string, string[]>)[id] ?? [];
    const it = (stepsIt as Record<string, string[]>)[id] ?? [];
    expect(en.length, slug).toBeGreaterThan(0);
    expect(it.length, slug).toBeGreaterThan(0);
    for (const step of [...en, ...it]) expect(step.trim(), slug).not.toBe("");
  }
  for (const [slug, own] of Object.entries(ownSteps)) {
    expect(own.it.length, slug).toBe(own.en.length);
    const id = (movekit as Record<string, { id: string }>)[slug]?.id ?? "";
    expect((stepsEn as Record<string, string[]>)[id], slug).toEqual(own.en);
    expect((stepsIt as Record<string, string[]>)[id], slug).toEqual(own.it);
  }
});

it("keeps the official catalog loggable and compatible without shipping private files", () => {
  const clips: Clips = {};
  for (const slug of Object.keys(movekit)) {
    clips[slug] = {
      provider: "movekit",
      mediaId: slug,
      video: slug + ".mp4",
      still: slug + ".webp",
      videoBytes: 1,
    };
  }
  expect(() => buildCatalog({})).toThrow(/Missing MoveKit/);
  const official = buildCatalog(clips);
  expect(official).toHaveLength(711);
  expect(new Set(official.map((e) => e.id)).size).toBe(official.length);
  expect(new Set(official.map((e) => e.slug)).size).toBe(official.length);
  for (const e of official) {
    expect(e.names.en.trim()).toBeTruthy();
    expect(e.names.it.trim()).toBeTruthy();
    expect(e.primary.length).toBeGreaterThan(0);
    ExerciseSchema.parse(libraryRow(e, "2026-01-01T00:00:00.000Z"));
    const local = CATALOG_BY_ID.get(e.id);
    if (!local) throw Error(e.slug);
    const now = "2026-01-01T00:00:00.000Z";
    expect(libraryRow(e, now)).toEqual(libraryRow(local, now));
    expect(local.slug).toBe(e.slug);
    expect(local.tracking).toBe(e.tracking);
    expect(timedMode(e.id)).toBe(
      e.tracking.endsWith("duration") ? e.tracking : null,
    );
  }
  expect(CATALOG).toHaveLength(official.length);
  expect(official.some((e) => e.media?.variantOf)).toBe(false);
  for (const [id, e] of SEEDS_BY_ID)
    if (!CATALOG_BY_ID.has(id)) expect(e.media).toBeUndefined();
});

it("shows the nearest clip, labelled, where the public library lacks the exact clip", () => {
  const bySlug = new Map(CATALOG.map((e) => [e.slug, e]));
  const sources = new Map(legacy.map((e) => [e.slug, e]));
  const own = new Set(legacy.flatMap((e) => (e.media ? [e.id] : [])));
  const keys = Object.entries(movekit);
  for (const [slug, target] of Object.entries(variants)) {
    const exercise = keys.find(([key]) => key === slug)?.[1];
    if (!exercise) throw Error("Unknown MoveKit exercise: " + slug);
    // An exact clip wins, so a variation for it would be dead data.
    expect(own.has(exercise.id), slug).toBe(false);
    const source = sources.get(target);
    if (!source?.media) throw Error("No clip for " + target);
    expect(bySlug.get(exercise.slug)?.media).toEqual({
      ...source.media,
      variantOf: CATALOG_BY_ID.get(source.id)?.names ?? source.names,
    });
  }
  const exact = CATALOG.filter((e) => e.media && !e.media.variantOf);
  const close = CATALOG.filter((e) => e.media?.variantOf);
  expect(exact).toHaveLength(238);
  expect(close).toHaveLength(Object.keys(variants).length);
  expect(CATALOG.filter((e) => !e.media)).toEqual([]);
});

// MoveKit only says "Back", "Core" or "Glutes": these are curated by hand.
it("names the specific muscles a movement family trains", () => {
  const rules: [RegExp, RegExp | null, string][] = [
    [/(^|-)rows?($|-)/, /upright|rear-delt/, "lats"],
    [/pull-?ups?($|-)|pulldown|chin-ups/, null, "lats"],
    [/chop|side-bend|side-plank|russian-twist/, null, "obliques"],
    [/hip-abduction|clamshell|curtsy/, null, "abductors"],
    [/hip-flexor/, null, "hip_flexors"],
  ];
  for (const [slug, e] of Object.entries(movekit)) {
    const muscles = [...e.primary, ...e.secondary];
    expect(new Set(muscles).size, slug).toBe(muscles.length);
    for (const [match, except, muscle] of rules)
      if (match.test(slug) && !except?.test(slug))
        expect(muscles, slug).toContain(muscle);
  }
});
