import { describe, expect, it } from "vitest";
import { acquireTabLock, waitForTabLock } from "./tabLock.ts";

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

describe("waitForTabLock", () => {
  it("queues for the lock (no ifAvailable) and resolves once granted", async () => {
    const seen: unknown[] = [];
    let grant: (lock: Lock) => unknown = () => undefined;
    const locks = {
      request: (
        _n: string,
        opts: unknown,
        cb: (lock: Lock | null) => unknown,
      ) => {
        seen.push(opts);
        grant = cb;
        return Promise.resolve();
      },
    } as unknown as LockManager;
    let done = false;
    const waiting = waitForTabLock(locks).then(() => {
      done = true;
    });
    await Promise.resolve();
    expect(done).toBe(false);
    expect(seen).toEqual([{}]);
    grant({ name: "reptile-db", mode: "exclusive" });
    await waiting;
    expect(done).toBe(true);
  });

  it("never resolves without the Web Locks API (nothing to wait for)", async () => {
    let done = false;
    void waitForTabLock(undefined).then(() => {
      done = true;
    });
    await new Promise((r) => setTimeout(r, 10));
    expect(done).toBe(false);
  });
});
