import { describe, expect, it } from "vitest";
import { HOW_TO, howToFor, SEED_EXERCISES } from "./index.ts";

const slugs = SEED_EXERCISES.map((e) => e.slug);

describe("how-to text", () => {
  it("every seed exercise has a how-to entry", () => {
    for (const s of slugs) expect(HOW_TO[s], s).toBeDefined();
  });

  it("no entry without a seed exercise", () => {
    for (const s of Object.keys(HOW_TO)) expect(slugs, s).toContain(s);
  });

  it("3 or 4 cues, same count in both languages", () => {
    for (const [s, h] of Object.entries(HOW_TO)) {
      expect([3, 4], s).toContain(h.cues.en.length);
      expect(h.cues.it.length, s).toBe(h.cues.en.length);
    }
  });

  it("cues are unique within an entry", () => {
    for (const [s, h] of Object.entries(HOW_TO)) {
      expect(new Set(h.cues.en).size, s).toBe(h.cues.en.length);
      expect(new Set(h.cues.it).size, s).toBe(h.cues.it.length);
    }
  });

  it("text is non-empty and short", () => {
    for (const [s, h] of Object.entries(HOW_TO)) {
      for (const d of [h.description.en, h.description.it]) {
        expect(d.trim(), s).not.toBe("");
        expect(d.length, `${s}: ${d}`).toBeLessThanOrEqual(140);
      }
      for (const c of [...h.cues.en, ...h.cues.it]) {
        expect(c.trim(), s).not.toBe("");
        expect(c.length, `${s}: ${c}`).toBeLessThanOrEqual(70);
        expect(c, s).not.toMatch(/\.$/);
      }
    }
  });

  it("howToFor maps seed ids and ignores others", () => {
    const bench = SEED_EXERCISES.find((e) => e.slug === "barbell-bench-press");
    expect(bench).toBeDefined();
    expect(howToFor(bench?.id ?? "")).toBe(HOW_TO["barbell-bench-press"]);
    expect(howToFor("not-a-seed")).toBeUndefined();
  });
});
