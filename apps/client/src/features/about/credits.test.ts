import { ATTRIBUTION } from "@reptile/exercise-data";
import { describe, expect, it } from "vitest";
import { buildCredits } from "./credits.ts";

const labels = {
  map: "Muscle map shapes",
  media: "Exercise images and animations",
  data: "Exercise data",
  adapted: "Adapted exercise data",
  permission: "used with permission",
  logo: "Logo concept",
};

describe("buildCredits", () => {
  it("credits the logo, the muscle map, the Gym visual media and the dataset", () => {
    expect(buildCredits(labels)).toEqual([
      {
        work: "Logo concept",
        author: "jabrele",
        sourceUrl: "https://jabrele.artstation.com/",
      },
      {
        work: "Adapted exercise data",
        author: "MoveKit",
        license: "CC BY 4.0",
        sourceUrl: "https://movekit.com/",
        notice: "https://creativecommons.org/licenses/by/4.0/",
      },
      {
        work: "Exercise images and animations",
        author: "Gym visual",
        license: "used with permission",
        sourceUrl: "https://gymvisual.com/",
        notice: ATTRIBUTION,
      },
      {
        work: "Exercise data",
        author: "Hasan Emir Yıldırım",
        license: "MIT",
        sourceUrl: "https://github.com/hasaneyldrm/exercises-dataset",
      },
      {
        work: "Muscle map shapes",
        author: "GV79",
        license: "MIT",
        sourceUrl: "https://github.com/GV79/react-body-highlighter",
      },
    ]);
  });
});
