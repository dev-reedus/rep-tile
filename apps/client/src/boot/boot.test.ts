import { describe, expect, it } from "vitest";
import { MIGRATIONS } from "../db/migrations.ts";
import { nodeConnection } from "../db/test/node-connection.ts";
import { boot } from "./boot.ts";

const ok = () => Promise.resolve(true);

describe("boot", () => {
  it("is locked when another tab holds the lock, and never connects", async () => {
    let connected = false;
    const state = await boot({
      lock: () => Promise.resolve(false),
      connect: () => {
        connected = true;
        return Promise.resolve(nodeConnection());
      },
      persist: ok,
    });
    expect(state).toEqual({ status: "locked" });
    expect(connected).toBe(false);
  });

  it("reports a connection failure", async () => {
    const state = await boot({
      lock: ok,
      connect: () => Promise.reject(new Error("no wasm")),
      persist: ok,
    });
    expect(state.status).toBe("error");
    expect(state.status === "error" && state.newerSchema).toBe(false);
  });

  it("flags a schema newer than this app", async () => {
    const conn = nodeConnection();
    await conn.run(
      `PRAGMA user_version = ${String(MIGRATIONS.length + 1)}`,
      [],
    );
    const state = await boot({
      lock: ok,
      connect: () => Promise.resolve(conn),
      persist: ok,
    });
    expect(state.status).toBe("error");
    expect(state.status === "error" && state.newerSchema).toBe(true);
  });

  it("opens the database", async () => {
    const state = await boot({
      lock: ok,
      connect: () => Promise.resolve(nodeConnection()),
      persist: () => Promise.resolve(false),
    });
    expect(state.status).toBe("ready");
    expect(state.status === "ready" && state.storagePersisted).toBe(false);
  });

  it("seeds the exercise library", async () => {
    const state = await boot({
      lock: ok,
      connect: () => Promise.resolve(nodeConnection()),
      persist: ok,
    });
    expect(state.status).toBe("ready");
    if (state.status !== "ready") return;
    const rows = await state.ctx.db.all("SELECT id FROM exercises");
    expect(rows.length).toBeGreaterThanOrEqual(45);
  });
});
