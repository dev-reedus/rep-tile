import { describe, expect, it } from "vitest";
import { requestPersistentStorage } from "./storage.ts";

function fakeStorage(persisted: boolean, grant: boolean) {
  let persistCalls = 0;
  const storage = {
    persisted: () => Promise.resolve(persisted),
    persist: () => {
      persistCalls++;
      return Promise.resolve(grant);
    },
  } as unknown as StorageManager;
  return { storage, calls: () => persistCalls };
}

describe("requestPersistentStorage", () => {
  it("native is always persistent and never asks", async () => {
    const f = fakeStorage(false, false);
    expect(await requestPersistentStorage(f.storage, true)).toBe(true);
    expect(f.calls()).toBe(0);
  });
  it("does not ask again when already persisted", async () => {
    const f = fakeStorage(true, false);
    expect(await requestPersistentStorage(f.storage, false)).toBe(true);
    expect(f.calls()).toBe(0);
  });
  it("reports a refusal", async () => {
    const f = fakeStorage(false, false);
    expect(await requestPersistentStorage(f.storage, false)).toBe(false);
    expect(f.calls()).toBe(1);
  });
  it("reports a grant", async () => {
    expect(
      await requestPersistentStorage(fakeStorage(false, true).storage, false),
    ).toBe(true);
  });
  it("missing API reports false", async () => {
    expect(await requestPersistentStorage(undefined, false)).toBe(false);
  });
});
