import { describe, expect, it } from "vitest";
import { acquireTabLock } from "./tabLock.ts";

function fakeLocks(granted: boolean): LockManager {
  return {
    request: (
      _name: string,
      _opts: unknown,
      cb: (lock: Lock | null) => unknown,
    ) => {
      void cb(granted ? { name: "reptile-db", mode: "exclusive" } : null);
      return Promise.resolve();
    },
    query: () => Promise.resolve({}),
  } as unknown as LockManager;
}

describe("acquireTabLock", () => {
  it("returns true when the lock is granted", async () => {
    expect(await acquireTabLock(fakeLocks(true))).toBe(true);
  });
  it("returns false when another tab holds it", async () => {
    expect(await acquireTabLock(fakeLocks(false))).toBe(false);
  });
  it("returns true without the Web Locks API", async () => {
    expect(await acquireTabLock(undefined)).toBe(true);
  });
});
