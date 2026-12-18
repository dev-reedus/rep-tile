import { z } from "zod";
import { WeightUnitSchema, type Setting } from "./schemas.ts";
/**
 * Fixed id per setting key (like seed exercises), so every device writes the
 * same row for a key and last-write-wins sync works per setting.
 * Never change an id once shipped; add new keys at the end.
 */
export const SETTING_IDS = {
  weight_unit: "01a277b5-1291-776d-9c22-bbaf02a61f67",
  theme: "01a277b5-1293-752f-bd46-63f079959f5c",
  language: "01a277b5-1293-752f-bd46-63f079959f5d",
  weight_step: "01a277b5-1293-752f-bd46-63f079959f5e",
  bar_weight: "01a277b5-1293-752f-bd46-63f079959f5f",
  plates: "01a277b5-1293-752f-bd46-63f079959f60",
  rest_defaults: "01a277b5-1293-752f-bd46-63f079959f61",
  e1rm_formula: "01a277b5-1293-752f-bd46-63f079959f62",
  keep_awake: "01a277b5-1293-752f-bd46-63f079959f63",
  last_backup_at: "01a277b5-1293-752f-bd46-63f079959f64",
  rest_vibration: "01a277b5-1293-752f-bd46-63f079959f65",
  rest_sound: "01a277b5-1293-752f-bd46-63f079959f66",
  plates_unit: "01a277b5-1293-752f-bd46-63f079959f67",
  backup_reminder_dismissed_at: "01a277b5-1293-752f-bd46-63f079959f68",
  /** Device-local: the bundled exercise catalog version last synced into the DB. */
  catalog_version: "01a277b5-1293-752f-bd46-63f079959f69",
  favorite_exercises: "01a277b5-1293-752f-bd46-63f079959f6a",
} as const;

/** Settings tied to this device or to backups: never exported or imported. */
export const LOCAL_SETTINGS: readonly string[] = [
  "last_backup_at",
  "backup_reminder_dismissed_at",
  "catalog_version",
];

const EntrySchema = z.object({
  weight: z.number().positive(),
  on: z.boolean(),
  custom: z.boolean(),
});
export const PlateListsSchema = z.object({
  kg: z.array(EntrySchema),
  lb: z.array(EntrySchema),
});

/** Valid plates: more than 0, less than 100, at most 2 decimals. */
export function isValidPlate(weight: number): boolean {
  return (
    Number.isFinite(weight) &&
    weight > 0 &&
    weight < 100 &&
    Math.abs(weight * 100 - Math.round(weight * 100)) < 1e-9
  );
}
/** Validate settings with a defined client format. Future keys are ignored on import. */
export function validSetting({ key, value }: Setting): boolean {
  switch (key) {
    case "favorite_exercises":
      return z.array(z.uuid()).safeParse(value).success;
    case "weight_unit":
    case "plates_unit":
      return WeightUnitSchema.safeParse(value).success;
    case "language":
      return value === "it" || value === "en";
    case "theme":
      return value === "light" || value === "dark" || value === "system";
    case "keep_awake":
    case "rest_sound":
    case "rest_vibration":
      return typeof value === "boolean";
    case "plates": {
      const parsed = PlateListsSchema.safeParse(value);
      return (
        parsed.success &&
        Object.values(parsed.data).every(
          (list) =>
            list.every((p) => isValidPlate(p.weight)) &&
            new Set(list.map((p) => p.weight)).size === list.length,
        )
      );
    }
    default:
      return true;
  }
}
