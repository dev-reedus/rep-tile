import { EquipmentSchema, MuscleSchema } from "@reptile/shared";
import { CATALOG } from "@reptile/exercise-data";
import { describe, expect, it } from "vitest";
import en from "../../i18n/en.json";
import it_ from "../../i18n/it.json";
import { exerciseDisplayName } from "./names.ts";

const bench = CATALOG.find((e) => e.slug === "barbell-bench-press");

describe("exerciseDisplayName", () => {
  it("uses the bundled name of a seed exercise in each language", () => {
    const ex = { id: bench?.id ?? "", name: "stored" };
    expect(exerciseDisplayName(ex, "en")).toBe("Barbell Bench Press");
    expect(exerciseDisplayName(ex, "it")).toBe(
      "Distensioni su panca piana con bilanciere",
    );
  });
  it("uses the stored name of a custom exercise", () => {
    const ex = {
      id: "01a279ae-5bdd-79a7-b40b-000000000001",
      name: "Landmine press",
    };
    expect(exerciseDisplayName(ex, "it")).toBe("Landmine press");
  });
});

describe("labels", () => {
  it("every muscle and equipment value has a label in en and it", () => {
    for (const m of MuscleSchema.options) {
      expect(en.muscles[m], m).toBeTruthy();
      expect(it_.muscles[m], m).toBeTruthy();
    }
    for (const q of EquipmentSchema.options) {
      expect(en.equipment[q], q).toBeTruthy();
      expect(it_.equipment[q], q).toBeTruthy();
    }
  });
});
