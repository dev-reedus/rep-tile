import { expect, it } from "vitest";
import { SyncPush, orderedAt, SETTING_IDS } from "./index.ts";
const now = "2026-02-01T10:00:00.000Z";
const change = {
  mutation: "a".repeat(32),
  table: "settings",
  row: {
    id: SETTING_IDS.theme,
    key: "theme",
    value: "dark",
    user_id: null,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  },
};
it("only accepts portable settings with canonical keys and unique row identities", () => {
  const valid = (changes: unknown[]) =>
    SyncPush.safeParse({ since: 0, now, changes }).success;
  expect(valid([change])).toBe(true);
  expect(valid([change, change])).toBe(false);
  for (const patch of [
    { value: "oops" },
    { id: SETTING_IDS.language },
    { key: "catalog_version", id: SETTING_IDS.catalog_version },
  ])
    expect(valid([{ ...change, row: { ...change.row, ...patch } }])).toBe(
      false,
    );
  expect(valid([])).toBe(false);
});
it("orders by edit age on the server clock, even on a fast phone", () => {
  expect(orderedAt("2030-01-01T09:59:55Z", "2030-01-01T10:00:00Z", 10000)).toBe(
    5000,
  );
  expect(orderedAt("2030-01-01T10:00:00Z", now, 10000)).toBe(10000);
});
