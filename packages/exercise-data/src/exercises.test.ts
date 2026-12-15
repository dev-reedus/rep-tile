import { EquipmentSchema, MuscleSchema } from "@reptile/shared";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { SEED_BY_ID, SEED_EXERCISES } from "./index.ts";

const slugs = SEED_EXERCISES.map((e) => e.slug);
const bySlug = (slug: string) => SEED_EXERCISES.find((e) => e.slug === slug);

describe("seed exercises", () => {
  it("has between 45 and 60 exercises", () => {
    expect(SEED_EXERCISES.length).toBeGreaterThanOrEqual(45);
    expect(SEED_EXERCISES.length).toBeLessThanOrEqual(60);
  });

  it("ids are unique valid UUIDs", () => {
    const ids = SEED_EXERCISES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(z.uuid().safeParse(id).success).toBe(true);
  });

  it("slugs are unique kebab-case", () => {
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("equipment and muscles parse against the shared enums", () => {
    for (const e of SEED_EXERCISES) {
      expect(EquipmentSchema.safeParse(e.equipment).success).toBe(true);
      for (const m of [...e.primary, ...e.secondary]) {
        expect(MuscleSchema.safeParse(m).success).toBe(true);
      }
    }
  });

  it("every exercise has a primary muscle and no muscle in both lists", () => {
    for (const e of SEED_EXERCISES) {
      expect(e.primary.length, e.slug).toBeGreaterThan(0);
      for (const m of e.primary) expect(e.secondary, e.slug).not.toContain(m);
    }
  });

  it("names are non-empty in both languages", () => {
    for (const e of SEED_EXERCISES) {
      expect(e.names.en.trim(), e.slug).not.toBe("");
      expect(e.names.it.trim(), e.slug).not.toBe("");
    }
  });

  it("default rest is 90, 120 or 180 seconds", () => {
    for (const e of SEED_EXERCISES) {
      expect([90, 120, 180], e.slug).toContain(e.defaultRestSec);
    }
  });

  it("has no timed holds", () => {
    for (const s of slugs) expect(s).not.toMatch(/plank|hold|wall-sit/);
  });

  it("includes the staples", () => {
    for (const s of [
      "barbell-back-squat",
      "barbell-bench-press",
      "barbell-deadlift",
      "overhead-press",
      "barbell-row",
      "pull-up",
      "chin-up",
      "dip",
      "push-up",
      "dumbbell-curl",
      "dumbbell-lateral-raise",
      "leg-press",
      "lat-pulldown",
      "hip-thrust",
      "standing-calf-raise",
    ]) {
      expect(slugs).toContain(s);
    }
  });

  it("bodyweight staples use bodyweight equipment", () => {
    for (const s of ["pull-up", "chin-up", "dip", "push-up"]) {
      expect(bySlug(s)?.equipment).toBe("bodyweight");
    }
  });

  it("SEED_BY_ID has every exercise", () => {
    expect(SEED_BY_ID.size).toBe(SEED_EXERCISES.length);
    for (const e of SEED_EXERCISES) expect(SEED_BY_ID.get(e.id)).toBe(e);
  });
});
