import { describe, expect, test } from "vitest";
import { z } from "zod";
import { listOutbox } from "./outbox.ts";
import { SETTING_IDS, getSetting, setSetting } from "./settings.ts";
import { testContext } from "./test/helpers.ts";

describe("settings", () => {
  test("an unset key returns null", async () => {
    const ctx = await testContext();
    expect(await getSetting(ctx, "theme")).toBeNull();
  });

  test("set then get returns the value, including objects", async () => {
    const ctx = await testContext();
    await setSetting(ctx, "theme", "dark");
    await setSetting(ctx, "plates", { kg: [25, 20, 15], bar: 20 });
    expect(await getSetting(ctx, "theme")).toBe("dark");
    expect(await getSetting(ctx, "plates")).toEqual({
      kg: [25, 20, 15],
      bar: 20,
    });
  });

  test("setting a key twice keeps one row with the fixed id", async () => {
    const ctx = await testContext();
    await setSetting(ctx, "weight_unit", "kg");
    await setSetting(ctx, "weight_unit", "lb");
    const rows = await ctx.db.all<{
      id: string;
      value: string;
      created_at: string;
      updated_at: string;
    }>("SELECT id, value, created_at, updated_at FROM settings");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).toBe(SETTING_IDS.weight_unit);
    expect(rows[0]?.value).toBe('"lb"');
    expect((rows[0]?.updated_at ?? "") > (rows[0]?.created_at ?? "")).toBe(
      true,
    );
    expect(await listOutbox(ctx.db)).toEqual([
      expect.objectContaining({
        table_name: "settings",
        row_id: SETTING_IDS.weight_unit,
        op: "upsert",
      }),
    ]);
  });

  test("setting ids are unique valid UUIDs", () => {
    const ids = Object.values(SETTING_IDS);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(z.uuid().safeParse(id).success).toBe(true);
  });
});
