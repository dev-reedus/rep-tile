import type { Exercise } from "@reptile/shared";
import { CATALOG } from "@reptile/exercise-data";
import { describe, expect, it } from "vitest";
import { exerciseDisplayName } from "./names.ts";
import {
  filterExercises,
  normalizeForSearch,
  type ExerciseFilter,
} from "./search.ts";

const NOW = "2026-01-01T00:00:00.000Z";
const rows: Exercise[] = CATALOG.map((e) => ({
  id: e.id,
  created_at: NOW,
  updated_at: NOW,
  deleted_at: null,
  user_id: null,
  name: e.names.en,
  aliases: [...e.aliases.en, e.names.it, ...e.aliases.it],
  equipment: e.equipment,
  primary_muscles: e.primary,
  secondary_muscles: e.secondary,
  is_custom: false,
  default_rest_sec: e.defaultRestSec,
  unit_override: null,
  image_key: null,
  source: "seed",
  bar_weight_value: null,
  bar_weight_unit: null,
}));
const custom: Exercise = {
  ...(rows[0] as Exercise),
  id: "01a279ae-5bdd-79a7-b40b-000000000001",
  name: "Landmine press",
  aliases: ["Landmina"],
  equipment: "other",
  primary_muscles: ["front_delts"],
  secondary_muscles: [],
  is_custom: true,
  source: "user",
  bar_weight_value: null,
  bar_weight_unit: null,
};
const all = [...rows, custom];
const f = (p: Partial<ExerciseFilter>): ExerciseFilter => ({
  query: "",
  muscles: [],
  equipment: null,
  ...p,
});
const names = (list: Exercise[], lang: "en" | "it" = "en") =>
  list.map((e) => exerciseDisplayName(e, lang));

describe("normalizeForSearch", () => {
  it("lowercases, strips accents and collapses spaces", () => {
    expect(normalizeForSearch("  Àlzate   Laterali ")).toBe("alzate laterali");
  });
});

const customNamed = (name: string, n: number): Exercise => ({
  ...custom,
  id: `01a279ae-5bdd-79a7-b40b-00000000010${String(n)}`,
  name,
  aliases: [],
});

describe("filterExercises", () => {
  it("finds an exercise by its abbreviation", () => {
    expect(names(filterExercises(all, f({ query: "rdl" }), "en"))).toContain(
      "Barbell Romanian Deadlift",
    );
  });
  it("finds Italian aliases and ignores accents", () => {
    expect(
      names(filterExercises(all, f({ query: "àlzate laterali" }), "it"), "it"),
    ).toContain("Alzate laterali con manubri");
  });
  it("ranks exact matches, then prefixes, then the rest, each by name", () => {
    const list = [
      customNamed("Wide bench press", 1),
      customNamed("Bench press with chains", 2),
      customNamed("Alpha wide bench press", 3),
      customNamed("Bench press", 4),
    ];
    expect(
      names(filterExercises(list, f({ query: "bench press" }), "en")),
    ).toEqual([
      "Bench press",
      "Bench press with chains",
      "Alpha wide bench press",
      "Wide bench press",
    ]);
  });
  it("puts the exact alias first in the library", () => {
    expect(
      names(filterExercises(all, f({ query: "bench press" }), "en"))[0],
    ).toBe("Barbell Bench Press");
  });

  it("finds Italian names from an English UI", () => {
    expect(
      names(filterExercises(all, f({ query: "panca piana" }), "en")),
    ).toContain("Barbell Bench Press");
  });
  it("is case-insensitive", () => {
    expect(names(filterExercises(all, f({ query: "STACCO" }), "en"))).toContain(
      "Barbell Deadlift",
    );
  });
  it("finds English names from an Italian UI", () => {
    expect(
      names(filterExercises(all, f({ query: "bench" }), "it"), "it"),
    ).toContain("Distensioni su panca piana con bilanciere");
  });
  it("finds every curl", () => {
    const hits = names(filterExercises(all, f({ query: "curl" }), "en"));
    for (const n of [
      "Barbell Curl",
      "Dumbbell Curl",
      "Dumbbell Hammer Curl",
      "Cable Bar Curl",
    ]) {
      expect(hits).toContain(n);
    }
  });
  it("matches aliases, including custom ones", () => {
    expect(names(filterExercises(all, f({ query: "rdl" }), "en"))).toContain(
      "Barbell Romanian Deadlift",
    );
    expect(names(filterExercises(all, f({ query: "landmina" }), "en"))).toEqual(
      ["Landmine press"],
    );
  });
  it("muscle filter matches secondary muscles too", () => {
    const hits = names(filterExercises(all, f({ muscles: ["triceps"] }), "en"));
    expect(hits).toContain("Barbell Bench Press");
    expect(hits).toContain("Cable Bar Pushdown");
    expect(hits).not.toContain("Barbell Curl");
  });
  it("several muscles match only exercises that work all of them", () => {
    const hits = filterExercises(
      all,
      f({ muscles: ["triceps", "chest"] }),
      "en",
    );
    expect(names(hits)).toContain("Barbell Bench Press");
    expect(names(hits)).not.toContain("Cable Bar Pushdown");
    for (const e of hits)
      expect([...e.primary_muscles, ...e.secondary_muscles]).toEqual(
        expect.arrayContaining(["triceps", "chest"]),
      );
  });
  it("combines equipment and query", () => {
    const hits = filterExercises(
      all,
      f({ query: "press", equipment: "dumbbell" }),
      "en",
    );
    expect(hits.length).toBeGreaterThan(10);
    expect(hits.every((e) => e.equipment === "dumbbell")).toBe(true);
    // Its Italian alias is "French press da seduti con un manubrio".
    expect(names(hits)).toEqual(
      expect.arrayContaining([
        "Dumbbell Bench Press",
        "Dumbbell Incline Bench Press",
        "Dumbbell Seated Overhead Tricep Extension",
      ]),
    );
  });
  it("an empty filter returns everything sorted in the UI language", () => {
    const it_ = names(filterExercises(all, f({}), "it"), "it");
    expect(it_).toHaveLength(all.length);
    expect(it_.indexOf("Alzate laterali con manubri")).toBeLessThan(
      it_.indexOf("Curl con manubri in piedi"),
    );
    expect([...it_].sort((a, b) => a.localeCompare(b, "it"))).toEqual(it_);
  });
});
