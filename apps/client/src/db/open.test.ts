import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { openDatabase } from "./index.ts";
import { nodeConnection } from "./test/node-connection.ts";

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe("openDatabase", () => {
  test("migrates a fresh database and creates the device row", async () => {
    const ctx = await openDatabase(nodeConnection());
    expect(await ctx.db.all("PRAGMA user_version")).toEqual([
      { user_version: 9 },
    ]);
    const devices = await ctx.db.all<{ id: string }>("SELECT id FROM device");
    expect(devices).toHaveLength(1);
  });

  test("reopening keeps the same device id", async () => {
    const dir = mkdtempSync(join(tmpdir(), "reptile-db-"));
    dirs.push(dir);
    const file = join(dir, "test.db");

    const first = nodeConnection(file);
    const a = await openDatabase(first);
    const [deviceA] = await a.db.all<{ id: string }>("SELECT id FROM device");
    first.close();

    const second = nodeConnection(file);
    const b = await openDatabase(second);
    const devices = await b.db.all<{ id: string }>("SELECT id FROM device");
    second.close();

    expect(devices).toEqual([deviceA]);
  });
});
