import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ATTRIBUTION } from "./attribution.ts";

const read = (p: string) =>
  readFileSync(new URL(`../../../${p}`, import.meta.url), "utf8");

describe("Gym visual attribution", () => {
  it.each([
    "README.md",
    "packages/exercise-data/LICENSES.md",
    "packages/exercise-data/media/NOTICE.md",
  ])("%s carries the notice verbatim", (file) => {
    expect(read(file)).toContain(ATTRIBUTION);
  });

  it("third-party notices credit the exercise dataset", () => {
    expect(read("apps/client/THIRD_PARTY_NOTICES.md")).toContain(
      "Hasan Emir Yıldırım",
    );
  });
});
