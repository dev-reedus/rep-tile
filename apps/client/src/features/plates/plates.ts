import {
  DEFAULT_PLATES,
  type Bar,
  type Exercise,
  type PlateStock,
  type WeightUnit,
} from "@reptile/shared";
import { z } from "zod";
import type { DbContext } from "../../db/context.ts";
import { updateRow } from "../../db/repository.ts";
import { withTransaction } from "../../db/transaction.ts";
import { getSetting, setSetting } from "../../db/settings.ts";
import { weightUnit } from "../history/useWorkoutSummary.ts";

export type PlateEntry = { weight: number; on: boolean; custom: boolean };
export type PlateLists = Record<WeightUnit, PlateEntry[]>;

const EntrySchema = z.object({
  weight: z.number().positive(),
  on: z.boolean(),
  custom: z.boolean(),
});
export const PlateListsSchema = z.object({
  kg: z.array(EntrySchema),
  lb: z.array(EntrySchema),
});

const defaults = (unit: WeightUnit): PlateEntry[] =>
  DEFAULT_PLATES[unit].map((weight) => ({ weight, on: true, custom: false }));

/** The saved plate lists, or the defaults (all on) when none or unreadable. */
export async function getPlateLists(ctx: DbContext): Promise<PlateLists> {
  const parsed = PlateListsSchema.safeParse(await getSetting(ctx, "plates"));
  return parsed.success
    ? parsed.data
    : { kg: defaults("kg"), lb: defaults("lb") };
}

async function change(
  ctx: DbContext,
  unit: WeightUnit,
  fn: (list: PlateEntry[]) => PlateEntry[],
): Promise<void> {
  const lists = await getPlateLists(ctx);
  await setSetting(ctx, "plates", { ...lists, [unit]: fn(lists[unit]) });
}

export function setPlateOn(
  ctx: DbContext,
  unit: WeightUnit,
  weight: number,
  on: boolean,
): Promise<void> {
  return change(ctx, unit, (list) =>
    list.map((p) => (p.weight === weight ? { ...p, on } : p)),
  );
}

/** Valid plates: more than 0, less than 100, at most 2 decimals. */
export function isValidPlate(weight: number): boolean {
  return (
    Number.isFinite(weight) &&
    weight > 0 &&
    weight < 100 &&
    Math.abs(weight * 100 - Math.round(weight * 100)) < 1e-9
  );
}

/** Adds a custom plate (switched on), kept heaviest first. */
export async function addPlate(
  ctx: DbContext,
  unit: WeightUnit,
  weight: number,
): Promise<"added" | "exists" | "invalid"> {
  if (!isValidPlate(weight)) return "invalid";
  const lists = await getPlateLists(ctx);
  if (lists[unit].some((p) => p.weight === weight)) return "exists";
  await setSetting(ctx, "plates", {
    ...lists,
    [unit]: [...lists[unit], { weight, on: true, custom: true }].sort(
      (a, b) => b.weight - a.weight,
    ),
  });
  return "added";
}

/** Removes a custom plate; standard plates can only be switched off. */
export function removePlate(
  ctx: DbContext,
  unit: WeightUnit,
  weight: number,
): Promise<void> {
  return change(ctx, unit, (list) =>
    list.filter((p) => !(p.custom && p.weight === weight)),
  );
}

/** The plates switched on in `unit`, for calculatePlates (unlimited). */
export function stockFor(lists: PlateLists, unit: WeightUnit): PlateStock[] {
  return lists[unit].filter((p) => p.on).map((p) => ({ weight: p.weight }));
}

/** The bar saved on the exercise, or null for the default. */
export function exerciseBar(
  exercise: Pick<Exercise, "bar_weight_value" | "bar_weight_unit">,
): Bar | null {
  const { bar_weight_value: value, bar_weight_unit: unit } = exercise;
  return value === null || unit === null ? null : { value, unit };
}

export function setExerciseBar(
  ctx: DbContext,
  exerciseId: string,
  bar: Bar | null,
): Promise<void> {
  return withTransaction(ctx, async (tx) => {
    await updateRow(tx, "exercises", exerciseId, {
      bar_weight_value: bar?.value ?? null,
      bar_weight_unit: bar?.unit ?? null,
    });
  });
}

/** "2.5 kg", in the locale's number format. */
export function plateText(
  weight: number,
  unit: WeightUnit,
  locale: string,
): string {
  const n = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  return `${n.format(weight)} ${unit}`;
}

/** The unit of the gym's plates: chosen in Settings, else the app's unit. */
export async function getPlatesUnit(ctx: DbContext): Promise<WeightUnit> {
  const saved = await getSetting(ctx, "plates_unit");
  return saved === "kg" || saved === "lb" ? saved : weightUnit(ctx);
}

export function setPlatesUnit(ctx: DbContext, unit: WeightUnit): Promise<void> {
  return setSetting(ctx, "plates_unit", unit);
}
