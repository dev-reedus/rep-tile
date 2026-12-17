import { z } from "zod";
import { describe, expect, it } from "vitest";
import {
  UndecidedDelt,
  buildCatalog,
  mapEquipment,
  mapMuscles,
  restFor,
  slugify,
  trackingFor,
  uuidv5,
  type Curation,
  type Source,
} from "./mapping.ts";

function src(over: Partial<Source>): Source {
  return {
    id: "0001",
    name: "barbell bench press",
    category: "chest",
    equipment: "barbell",
    target: "pectorals",
    secondary_muscles: [],
    media_id: "AAAAAAA",
    instruction_steps: { en: ["Lie down."], it: ["Sdraiati."] },
    ...over,
  };
}

describe("mapEquipment", () => {
  it.each([
    ["ez barbell", "barbell"],
    ["smith machine", "machine"],
    ["weighted", "bodyweight"],
    ["resistance band", "band"],
    ["tire", "other"],
  ])("%s → %s", (raw, want) => {
    expect(mapEquipment(raw)).toBe(want);
  });
  it("throws on an unknown term", () => {
    expect(() => mapEquipment("jetpack")).toThrow(/jetpack/);
  });
});

describe("mapMuscles", () => {
  it("groups lower legs and neck and keeps the original terms", () => {
    const terms = [
      "ankles",
      "ankle stabilizers",
      "feet",
      "shins",
      "sternocleidomastoid",
    ];
    expect(
      mapMuscles(src({ target: "calves", secondary_muscles: terms })),
    ).toEqual({ primary: ["calves"], secondary: ["traps"], unmapped: terms });
  });
  it("maps target and secondary, keeping unmapped terms", () => {
    expect(
      mapMuscles(
        src({
          secondary_muscles: ["triceps", "shoulders", "serratus anterior"],
        }),
      ),
    ).toEqual({
      primary: ["chest"],
      secondary: ["triceps", "front_delts", "serratus"],
      unmapped: [],
    });
  });
  it("uses name rules for generic delts", () => {
    expect(
      mapMuscles(src({ name: "dumbbell lateral raise", target: "delts" }))
        .primary,
    ).toEqual(["side_delts"]);
    expect(
      mapMuscles(src({ name: "cable rear delt row", target: "delts" })).primary,
    ).toEqual(["rear_delts"]);
  });
  it("needs a decision when no rule matches", () => {
    const s = src({ name: "band shoulder dislocate", target: "delts" });
    expect(() => mapMuscles(s)).toThrow(UndecidedDelt);
    expect(mapMuscles(s, "rear_delts").primary).toEqual(["rear_delts"]);
  });
  it("drops a secondary muscle equal to the primary", () => {
    expect(
      mapMuscles(src({ secondary_muscles: ["chest", "triceps"] })).secondary,
    ).toEqual(["triceps"]);
  });
});

describe("trackingFor", () => {
  it.each<[Partial<Source>, string]>([
    [{ name: "calf stretch with hands against wall" }, "duration"],
    [{ name: "run", category: "cardio" }, "distance_duration"],
    [{ name: "burpee", category: "cardio" }, "duration"],
    [{ name: "front plank", equipment: "body weight" }, "duration"],
    [{ name: "assisted pull-up", equipment: "assisted" }, "assisted_reps"],
    [{ name: "push-up", equipment: "body weight" }, "bodyweight_reps"],
    [{ name: "barbell curl", equipment: "barbell" }, "weight_reps"],
  ])("%o → %s", (over, want) => {
    const s = src(over);
    expect(trackingFor(s, mapEquipment(s.equipment))).toBe(want);
  });
});

describe("restFor", () => {
  it("rests longer after compound lifts", () => {
    expect(
      restFor("weight_reps", "barbell", "barbell full squat", ["quads"]),
    ).toBe(150);
    expect(
      restFor("weight_reps", "dumbbell", "dumbbell curl", ["biceps"]),
    ).toBe(90);
    expect(restFor("bodyweight_reps", "bodyweight", "pull-up", ["lats"])).toBe(
      150,
    );
    expect(restFor("duration", "bodyweight", "front plank", ["abs"])).toBe(60);
  });
});

describe("slugify", () => {
  it("makes kebab slugs", () => {
    expect(slugify("Barbell bench press (wide grip)")).toBe(
      "barbell-bench-press-wide-grip",
    );
    expect(slugify("Sled 45° leg press")).toBe("sled-45-leg-press");
  });
});

describe("uuidv5", () => {
  it("matches the RFC 4122 test vector", () => {
    const id = uuidv5(
      "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
      "www.example.com",
    );
    expect(id).toBe("2ed6657d-e927-568b-95e1-2665a8aea6a2");
    expect(z.uuid().safeParse(id).success).toBe(true);
  });
});

describe("buildCatalog", () => {
  const a = src({ media_id: "A", name: "barbell curl", target: "biceps" });
  const b = src({ media_id: "B", name: "barbell curl v. 2", target: "biceps" });
  const curlA = { en: "Barbell curl", it: "Curl con bilanciere" };
  const curlB = { ...curlA, mergeInto: "A" };
  const base: Curation = { A: curlA, B: curlB };

  it("drops merged records", () => {
    const { exercises, merged } = buildCatalog([a, b], base);
    expect(exercises.map((e) => e.media.mediaId)).toEqual(["A"]);
    expect(merged).toEqual(["B"]);
  });
  it("lets curation set the rest time", () => {
    const { exercises } = buildCatalog([a, b], {
      ...base,
      A: { ...curlA, rest: 75 },
    });
    expect(exercises[0]?.defaultRestSec).toBe(75);
  });
  it("throws on a missing or extra curation key", () => {
    expect(() => buildCatalog([a, b], { A: curlA })).toThrow(/B/);
    expect(() =>
      buildCatalog([a], { ...base, C: { en: "X", it: "X" } }),
    ).toThrow(/C/);
  });
  it("throws when two entries share a slug", () => {
    expect(() =>
      buildCatalog([a, b], {
        A: curlA,
        B: { en: "Barbell curl", it: "Curl" },
      }),
    ).toThrow(/barbell-curl/);
  });
  it("throws when mergeInto points at a missing or merged record", () => {
    expect(() =>
      buildCatalog([a, b], { A: curlA, B: { ...curlB, mergeInto: "Z" } }),
    ).toThrow(/Z/);
  });
  it("throws when an explicit slug is given twice (an old slug on two twins)", () => {
    expect(() =>
      buildCatalog([a, b], {
        A: { ...curlA, slug: "biceps-curl" },
        B: { en: "Other curl", it: "Altro curl", slug: "biceps-curl" },
      }),
    ).toThrow(/biceps-curl/);
  });
  it("throws when mergeInto points at a record that is itself merged", () => {
    const c = src({
      media_id: "C",
      name: "barbell curl v. 3",
      target: "biceps",
    });
    expect(() =>
      buildCatalog([a, b, c], { ...base, C: { ...curlA, mergeInto: "B" } }),
    ).toThrow(/B/);
  });
  it("uses an explicit slug", () => {
    const { exercises } = buildCatalog([a], {
      A: { en: "Barbell curl", it: "Curl", slug: "barbell-biceps-curl" },
    });
    expect(exercises[0]?.slug).toBe("barbell-biceps-curl");
  });
});
