// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { createKeepAwake } from "./keepAwake.ts";

function fakeWakeLock() {
  const sentinels: { released: boolean; release: () => Promise<void> }[] = [];
  const wakeLock = {
    request: vi.fn((type: string) => {
      expect(type).toBe("screen");
      const s = {
        released: false,
        release: () => {
          s.released = true;
          return Promise.resolve();
        },
      };
      sentinels.push(s);
      return Promise.resolve(s);
    }),
  };
  return {
    wakeLock: wakeLock as unknown as WakeLock,
    sentinels,
    request: wakeLock.request,
  };
}

describe("createKeepAwake", () => {
  it("native uses the plugin", async () => {
    const plugin = {
      keepAwake: vi.fn(() => Promise.resolve()),
      allowSleep: vi.fn(() => Promise.resolve()),
    };
    const k = createKeepAwake({ native: true, plugin });
    await k.keepAwake();
    await k.allowSleep();
    expect(plugin.keepAwake).toHaveBeenCalledOnce();
    expect(plugin.allowSleep).toHaveBeenCalledOnce();
  });

  it("web requests a screen wake lock and releases it", async () => {
    const f = fakeWakeLock();
    const k = createKeepAwake({
      native: false,
      wakeLock: f.wakeLock,
      doc: document,
    });
    await k.keepAwake();
    expect(f.request).toHaveBeenCalledOnce();
    await k.allowSleep();
    expect(f.sentinels[0]?.released).toBe(true);
  });

  it("re-acquires when the page becomes visible again while held", async () => {
    const f = fakeWakeLock();
    const k = createKeepAwake({
      native: false,
      wakeLock: f.wakeLock,
      doc: document,
    });
    await k.keepAwake();
    // The browser drops the lock when the page is hidden.
    if (f.sentinels[0]) f.sentinels[0].released = true;
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(() => {
      expect(f.request).toHaveBeenCalledTimes(2);
    });
    await k.allowSleep();
    document.dispatchEvent(new Event("visibilitychange"));
    await new Promise((r) => setTimeout(r, 0));
    expect(f.request).toHaveBeenCalledTimes(2);
  });

  it("is a silent no-op without the Wake Lock API", async () => {
    const k = createKeepAwake({ native: false, doc: document });
    await expect(k.keepAwake()).resolves.toBeUndefined();
    await expect(k.allowSleep()).resolves.toBeUndefined();
  });

  it("swallows a refused request", async () => {
    const wakeLock = {
      request: () => Promise.reject(new Error("NotAllowed")),
    } as unknown as WakeLock;
    const k = createKeepAwake({ native: false, wakeLock, doc: document });
    await expect(k.keepAwake()).resolves.toBeUndefined();
  });

  it("allowSleep while the request is still pending releases it once granted", async () => {
    let grant: (s: WakeLockSentinel) => void = () => undefined;
    const sentinel = {
      released: false,
      release: vi.fn(() => {
        sentinel.released = true;
        return Promise.resolve();
      }),
    };
    const wakeLock = {
      request: vi.fn(
        () =>
          new Promise<WakeLockSentinel>((r) => {
            grant = r;
          }),
      ),
    } as unknown as WakeLock;
    const k = createKeepAwake({ native: false, wakeLock, doc: document });
    const pending = k.keepAwake();
    await k.allowSleep();
    grant(sentinel as unknown as WakeLockSentinel);
    await pending;
    expect(sentinel.release).toHaveBeenCalledOnce();
  });
});
