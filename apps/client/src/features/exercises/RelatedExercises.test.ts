import {
  CATALOG,
  exerciseFamily,
  CATALOG_BY_SLUG,
} from "@reptile/exercise-data";
import { expect, it } from "vitest";
import { suggestedAlternatives } from "./RelatedExercises.tsx";

it("keeps variations separate and only suggests eligible alternatives", () => {
  const bench = CATALOG_BY_SLUG.get("barbell-bench-press");
  if (!bench) throw Error("missing bench press");
  const items = suggestedAlternatives(bench.id, "en", 4);
  expect(items.some((e) => e.equipment !== bench.equipment)).toBe(true);
  expect(
    items.every(
      (e) =>
        e.id !== bench.id && exerciseFamily(e.id) === exerciseFamily(bench.id),
    ),
  ).toBe(true);
  expect(
    suggestedAlternatives(
      bench.id,
      "it",
      4,
      new Map([[items[0]?.id ?? "", true]]),
    ),
  ).toEqual(items.slice(0, 1));
  expect(suggestedAlternatives("custom", "en", 4)).toEqual([]);
});
it("every curated family has distinct members with translated titles", () => {
  for (const e of CATALOG) {
    const group = exerciseFamily(e.id);
    if (!group) continue;
    expect(new Set(group.ids).size).toBeGreaterThan(1);
    expect(group.ids).toContain(e.id);
    expect(group.en.trim()).toBeTruthy();
    expect(group.it.trim()).toBeTruthy();
  }
});
