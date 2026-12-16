export type KeepAwake = {
  keepAwake(): Promise<void>;
  allowSleep(): Promise<void>;
};

type Deps = {
  native: boolean;
  plugin?: KeepAwake;
  wakeLock?: WakeLock;
  doc?: Document;
};

/**
 * Keeps the screen on. Native: the keep-awake plugin. Web: the Screen Wake
 * Lock API, re-acquired when the page becomes visible again (browsers drop
 * it on hide). Where unsupported or refused, a silent no-op.
 */
export function createKeepAwake(deps: Deps): KeepAwake {
  if (deps.native && deps.plugin) return deps.plugin;

  const { wakeLock, doc } = deps;
  let wanted = false;
  let sentinel: WakeLockSentinel | null = null;

  const acquire = async (): Promise<void> => {
    if (wakeLock === undefined) return;
    let got: WakeLockSentinel;
    try {
      got = await wakeLock.request("screen");
    } catch {
      sentinel = null;
      return;
    }
    // allowSleep ran while the request was pending: give it straight back.
    if (!wanted) {
      await got.release().catch(() => undefined);
      return;
    }
    sentinel = got;
  };

  doc?.addEventListener("visibilitychange", () => {
    if (
      wanted &&
      doc.visibilityState === "visible" &&
      (sentinel?.released ?? true)
    ) {
      void acquire();
    }
  });

  return {
    async keepAwake() {
      wanted = true;
      if (sentinel === null || sentinel.released) await acquire();
    },
    async allowSleep() {
      wanted = false;
      const s = sentinel;
      sentinel = null;
      try {
        await s?.release();
      } catch {
        // Already released by the browser.
      }
    },
  };
}
