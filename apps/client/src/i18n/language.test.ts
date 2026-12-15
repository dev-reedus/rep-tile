import { describe, expect, it } from "vitest";
import { resolveLanguage } from "./language.ts";

describe("resolveLanguage", () => {
  it("uses a valid stored setting", () => {
    expect(resolveLanguage("it", ["en-US"])).toBe("it");
  });
  it("falls back to the first device language when it is Italian", () => {
    expect(resolveLanguage(null, ["it-IT", "en"])).toBe("it");
  });
  it("only the first device language counts", () => {
    expect(resolveLanguage(null, ["fr-FR", "it"])).toBe("en");
  });
  it("ignores an invalid setting", () => {
    expect(resolveLanguage("de", ["it"])).toBe("it");
  });
  it("defaults to English", () => {
    expect(resolveLanguage(null, [])).toBe("en");
  });
});
