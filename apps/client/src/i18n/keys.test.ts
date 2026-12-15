import { describe, expect, it } from "vitest";
import en from "./en.json";
import it_ from "./it.json";

function flatten(obj: object, prefix = ""): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix === "" ? k : `${prefix}.${k}`;
    if (typeof v === "object" && v !== null)
      Object.assign(out, flatten(v as object, key));
    else out[key] = v;
  }
  return out;
}

describe("translations", () => {
  const enFlat = flatten(en);
  const itFlat = flatten(it_);
  it("en and it have the same keys", () => {
    expect(Object.keys(itFlat).sort()).toEqual(Object.keys(enFlat).sort());
  });
  it("no value is empty", () => {
    for (const v of [...Object.values(enFlat), ...Object.values(itFlat)]) {
      expect(typeof v === "string" && v.trim() !== "").toBe(true);
    }
  });
  it("Italian removal copy doesn't gender the exercise name", () => {
    // "Panca piana rimosso" is wrong; exercise names are of either gender.
    expect(itFlat["routines.editor.removed"]).toBe("Rimosso: {{name}}");
  });
  it("Italian drop announcement doesn't gender the exercise name", () => {
    expect(itFlat["log.dnd.end"]).toBe(
      "Rilasciato: {{name}}, posizione {{pos}} di {{total}}.",
    );
  });
});
