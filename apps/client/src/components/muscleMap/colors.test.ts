import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");

function tokens(theme: "dark" | "light"): Record<string, string> {
  const block = new RegExp(`\\.${theme} \\{([^}]*)\\}`).exec(css)?.[1] ?? "";
  return Object.fromEntries(
    [...block.matchAll(/--rt-([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [
      m[1] ?? "",
      m[2] ?? "",
    ]),
  );
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string | undefined, b: string | undefined): number {
  if (a === undefined || b === undefined) return 0;
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

describe.each(["dark", "light"] as const)(
  "muscle colours, %s theme",
  (theme) => {
    const t = tokens(theme);

    it("the idle body stands out from what's behind it", () => {
      expect(contrast(t.muscle, t.surface)).toBeGreaterThanOrEqual(1.5);
      expect(contrast(t.muscle, t.bg)).toBeGreaterThanOrEqual(1.5);
    });

    it("idle, secondary and primary are clear steps apart", () => {
      expect(contrast(t["muscle-secondary"], t.muscle)).toBeGreaterThanOrEqual(
        1.5,
      );
      expect(
        contrast(t["muscle-primary"], t["muscle-secondary"]),
      ).toBeGreaterThanOrEqual(1.5);
      expect(contrast(t["muscle-primary"], t.muscle)).toBeGreaterThanOrEqual(3);
    });

    it("secondary sits between idle and primary", () => {
      const [idle, sec, pri] = [
        t.muscle,
        t["muscle-secondary"],
        t["muscle-primary"],
      ].map((c) => luminance(c ?? "#000000")) as [number, number, number];
      expect(Math.min(idle, pri) < sec && sec < Math.max(idle, pri)).toBe(true);
    });
  },
);
