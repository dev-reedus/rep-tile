import { describe, expect, it, vi } from "vitest";
import { registerPwa, type RegisterSW } from "./registerPwa.ts";

describe("registerPwa", () => {
  it("does nothing on native", () => {
    const register = vi.fn<RegisterSW>();
    expect(registerPwa({ native: true, register })).toBeNull();
    expect(register).not.toHaveBeenCalled();
  });

  it("registers immediately and flips needRefresh when an update waits", async () => {
    let onNeedRefresh: (() => void) | undefined;
    const updateSW = vi.fn(() => Promise.resolve());
    const register: RegisterSW = (opts) => {
      expect(opts.immediate).toBe(true);
      onNeedRefresh = opts.onNeedRefresh;
      return updateSW;
    };
    const pwa = registerPwa({ native: false, register });
    expect(pwa).not.toBeNull();
    if (pwa === null) return;
    const seen: boolean[] = [];
    pwa.needRefresh.subscribe(() => seen.push(pwa.needRefresh.get()));
    expect(pwa.needRefresh.get()).toBe(false);
    onNeedRefresh?.();
    expect(pwa.needRefresh.get()).toBe(true);
    expect(seen).toEqual([true]);
    await pwa.update();
    expect(updateSW).toHaveBeenCalledWith(true);
  });
});
