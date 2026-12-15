export type RegisterSW = (opts: {
  immediate?: boolean;
  onNeedRefresh?: () => void;
}) => (reloadPage?: boolean) => Promise<void>;

export type Subscribable<T> = {
  get: () => T;
  subscribe: (fn: () => void) => () => void;
};

export type Pwa = {
  needRefresh: Subscribable<boolean>;
  /** Activates the waiting service worker and reloads. */
  update(): Promise<void>;
};

/** Registers the service worker on the web. Updates wait until the user reloads. */
export function registerPwa(deps: {
  native: boolean;
  register: RegisterSW;
}): Pwa | null {
  if (deps.native) return null;
  let needRefresh = false;
  const listeners = new Set<() => void>();
  const updateSW = deps.register({
    immediate: true,
    onNeedRefresh: () => {
      needRefresh = true;
      for (const fn of [...listeners]) fn();
    },
  });
  return {
    needRefresh: {
      get: () => needRefresh,
      subscribe: (fn) => {
        listeners.add(fn);
        return () => {
          listeners.delete(fn);
        };
      },
    },
    update: () => updateSW(true),
  };
}
