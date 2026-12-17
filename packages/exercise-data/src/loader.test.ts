import { describe, expect, it, vi } from "vitest";
import { cachedLoader } from "./loader.ts";

describe("cachedLoader", () => {
  it("loads each key once", async () => {
    const load = vi.fn((k: string) => Promise.resolve(k.toUpperCase()));
    const get = cachedLoader(load);
    expect(await get("en")).toBe("EN");
    expect(await get("en")).toBe("EN");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("forgets a failed load so the next call retries", async () => {
    const load = vi
      .fn<(k: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue("ok");
    const get = cachedLoader(load);
    await expect(get("it")).rejects.toThrow("offline");
    expect(await get("it")).toBe("ok");
  });
});
