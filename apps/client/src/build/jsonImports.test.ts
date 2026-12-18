import { describe, expect, it } from "vitest";
import { stripJsonImportAttributes } from "./jsonImports.ts";

describe("stripJsonImportAttributes", () => {
  it("drops the json attribute from a dynamic import Vite serves as JS", () => {
    const code = `import("/x/instructions.en.json?import", { with: { type: "json" } }).then(f)`;
    expect(stripJsonImportAttributes(code)).toBe(
      `import("/x/instructions.en.json?import").then(f)`,
    );
  });

  it("handles both imports of a ternary, with any spacing or quotes", () => {
    const code = `a ? import('/a.json?import',{with:{type:'json'}}) : import("/b.json?import", {\n  with: { type: "json" },\n})`;
    expect(stripJsonImportAttributes(code)).toBe(
      `a ? import('/a.json?import') : import("/b.json?import")`,
    );
  });

  it("leaves other imports alone", () => {
    const code = `import("/a.js", { with: { type: "json" } }); import("/b.json?import")`;
    expect(stripJsonImportAttributes(code)).toBe(code);
  });
});
