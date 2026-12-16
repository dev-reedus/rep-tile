import { SEED_EXERCISES, type SeedExercise } from "@reptile/exercise-data";
import { describe, expect, it } from "vitest";
import { buildCredits } from "./credits.ts";

const MAP = {
  work: "Muscle map shapes",
  author: "GV79",
  license: "MIT",
  sourceUrl: "https://github.com/GV79/react-body-highlighter",
};

function seed(slug: string, image?: SeedExercise["image"]): SeedExercise {
  return {
    id: slug,
    slug,
    names: { en: `${slug} en`, it: `${slug} it` },
    aliases: { en: [], it: [] },
    equipment: "barbell",
    primary: ["chest"],
    secondary: [],
    defaultRestSec: 90,
    ...(image === undefined ? {} : { image }),
  };
}

describe("buildCredits", () => {
  it("lists only the muscle map today", () => {
    expect(buildCredits(SEED_EXERCISES, "en", MAP.work)).toEqual([MAP]);
  });

  it("adds seeds with an image in order, named in the language", () => {
    const image = {
      author: "Jane",
      license: "CC BY 4.0",
      sourceUrl: "https://example.org/a",
    };
    const credits = buildCredits([seed("a"), seed("b", image)], "it", "Forme");
    expect(credits).toEqual([
      { ...MAP, work: "Forme" },
      { work: "b it", ...image },
    ]);
  });

  it("skips seeds without an image", () => {
    expect(buildCredits([seed("a")], "en", MAP.work)).toHaveLength(1);
  });
});
