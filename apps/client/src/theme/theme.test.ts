// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { applyTheme, resolveTheme } from "./theme.ts";

describe("resolveTheme", () => {
  it("uses an explicit setting", () => {
    expect(resolveTheme("light", true)).toBe("light");
  });
  it("system follows the device", () => {
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("system", true)).toBe("dark");
  });
  it("defaults to dark", () => {
    expect(resolveTheme(null, false)).toBe("dark");
    expect(resolveTheme(42, false)).toBe("dark");
  });
});

describe("applyTheme", () => {
  it("sets the class and color-scheme", () => {
    const el = document.createElement("html");
    el.classList.add("dark");
    applyTheme("light", el);
    expect(el.classList.contains("light")).toBe(true);
    expect(el.classList.contains("dark")).toBe(false);
    expect(el.style.colorScheme).toBe("light");
  });
});
