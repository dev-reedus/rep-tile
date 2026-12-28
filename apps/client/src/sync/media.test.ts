import { CATALOG } from "@reptile/exercise-data";
import { describe, expect, it } from "vitest";
import { mediaFor, parseRelease } from "./media.ts";

const hash = "a".repeat(24);
const clip = {
  video: hash + ".mp4",
  still: hash + ".webp",
  videoBytes: 12,
  stillBytes: 5,
};
const manifest = {
  schema: 1,
  version: hash,
  guidance: { en: hash + ".json", it: hash + ".json" },
  clips: Object.fromEntries(CATALOG.map(({ id }) => [id, clip])),
};
describe("runtime media", () => {
  it("selects only the requested catalog entry and preserves the public default", () => {
    const release = parseRelease(manifest);
    const [first] = CATALOG;
    if (!first) throw Error("missing catalog");
    expect(mediaFor(first.id, release)).toMatchObject({
      video: "movekit/" + clip.video,
      provider: "movekit",
      stillBytes: 5,
    });
    expect(mediaFor(first.id, null)).toBe(first.media);
    expect(mediaFor("custom", release)).toBeUndefined();
  });
  it("rejects incomplete manifests, external URLs and invalid sizes", () => {
    expect(() => parseRelease({ ...manifest, clips: {} })).toThrow();
    expect(() =>
      parseRelease({
        ...manifest,
        guidance: { ...manifest.guidance, en: "../data.json" },
      }),
    ).toThrow();
    for (const patch of [
      { video: "https://example.com/" + clip.video },
      { stillBytes: -2 },
    ]) {
      expect(() =>
        parseRelease({
          ...manifest,
          clips: { ...manifest.clips, more: { ...clip, ...patch } },
        }),
      ).toThrow();
    }
  });
});
