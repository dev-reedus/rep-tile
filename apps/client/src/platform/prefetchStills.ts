/** Cache the service worker serves stills from (vite.config.ts runtimeCaching). */
export const STILLS_CACHE = "exercise-stills";
const IN_FLIGHT = 4;

type Deps = {
  caches: CacheStorage | undefined;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  native: boolean;
};

export type StillPack = {
  url: string;
  integrity: string;
  entries: [url: string, offset: number, length: number][];
};

/** Process one pack at a time into the normal Workbox cache. The browser
 * checks the body hash. Only the extracted images need persistent storage. */
async function unpack(
  pack: StillPack,
  missing: Set<string>,
  cache: Cache,
  deps: Deps,
) {
  const response = await deps.fetch(pack.url, {
    priority: "low",
    cache: "no-store",
    integrity: pack.integrity,
  });
  if (response.status !== 200) return;
  const bytes = await response.blob();
  const last = pack.entries.at(-1);
  if (!last || bytes.size !== last[1] + last[2]) return;
  for (const [url, start, length] of pack.entries) {
    if (!missing.has(url)) continue;
    const image = bytes.slice(start, start + length, "image/webp");
    await cache.put(url, new Response(image));
  }
}

type NetworkHints = { saveData?: boolean; effectiveType?: string };
export function allowBackgroundImages(connection?: NetworkHints) {
  return (
    !connection?.saveData &&
    connection?.effectiveType !== "slow-2g" &&
    connection?.effectiveType !== "2g"
  );
}

// Visible images load directly in the list. Give them and user interactions
// priority over speculative requests. Missing files resume on the next launch.
export async function idleThumbnailBatch(): Promise<boolean> {
  const { connection } = navigator as Navigator & { connection?: NetworkHints };
  const available = () => navigator.onLine && allowBackgroundImages(connection);
  if (!available()) return false;
  if (document.hidden)
    await new Promise<void>((resolve) => {
      function visible() {
        if (!document.hidden) {
          document.removeEventListener("visibilitychange", visible);
          resolve();
        }
      }
      document.addEventListener("visibilitychange", visible);
    });
  await new Promise<void>((resolve) => setTimeout(resolve, 200));
  if (typeof window.requestIdleCallback === "function")
    await new Promise<void>((resolve) => {
      window.requestIdleCallback(() => {
        resolve();
      });
    });
  return !document.hidden && available();
}

/** Resume from cached image URLs. Never refetch the whole library individually
 * when a pack fails. A later launch can retry just the missing parts. */
export async function prefetchStills(
  urls: readonly string[],
  deps: Deps,
  loadPacks?: () => Promise<readonly StillPack[]>,
  nextBatch?: () => Promise<boolean>,
): Promise<void> {
  if (deps.native || deps.caches === undefined) return;
  const cache = await deps.caches.open(STILLS_CACHE);
  const missing = new Set(urls);
  for (const request of await cache.keys())
    missing.delete(new URL(request.url).pathname);
  if (!missing.size) return;
  const singles: string[] = [];
  if (loadPacks && missing.size > IN_FLIGHT) {
    for (const pack of await loadPacks()) {
      const needed = pack.entries.filter(([url]) => missing.has(url));
      if (needed.length <= IN_FLIGHT) {
        for (const [url] of needed) singles.push(url);
        continue;
      }
      try {
        await unpack(pack, missing, cache, deps);
      } catch {
        // A failed download or cache write must not block other packs.
      }
    }
  } else singles.push(...missing);

  // Small updates are cheaper as individual WebPs.
  let next = 0;
  async function worker(end: number) {
    while (next < end) {
      const url = singles[next++];
      if (!url) return;
      try {
        if (nextBatch && (await cache.match(url))) continue;
        const res = await deps.fetch(url, { priority: "low" });
        if (res.status === 200) await cache.put(url, res);
      } catch {
        // Retry on a later launch.
      }
    }
  }
  while (next < singles.length) {
    if (nextBatch && !(await nextBatch())) return;
    const end = nextBatch
      ? Math.min(next + 16, singles.length)
      : singles.length;
    await Promise.all(
      Array.from(
        { length: Math.min(end - next, nextBatch ? 2 : IN_FLIGHT) },
        () => worker(end),
      ),
    );
  }
}

/** Cache the service worker serves videos from (vite.config.ts runtimeCaching). */
export const VIDEOS_CACHE = "exercise-videos";

/**
 * Web only: stores a whole video the first time it plays. Players ask for
 * byte ranges (206 responses, which the service worker does not cache); with
 * the full file cached it serves those ranges offline.
 */
export async function cacheVideo(url: string, deps: Deps): Promise<void> {
  if (deps.native || deps.caches === undefined) return;
  try {
    const cache = await deps.caches.open(VIDEOS_CACHE);
    if ((await cache.match(url)) !== undefined) return;
    const res = await deps.fetch(url, { priority: "low" });
    if (res.status === 200) await cache.put(url, res);
  } catch {
    // Offline or blocked: tried again on the next play.
  }
}

/** The browser's own Cache Storage and fetch; nothing on native. */
export function browserMediaDeps(native: boolean): Deps {
  return {
    caches:
      typeof window !== "undefined" && "caches" in window
        ? window.caches
        : undefined,
    fetch: (url, init) => fetch(url, init),
    native,
  };
}

/**
 * Web only: deletes cached stills and videos whose path is not in `keep`
 * (files from an earlier catalog; names are content-hashed, so they would
 * otherwise stay forever).
 */
export async function pruneMediaCaches(
  keep: ReadonlySet<string>,
  deps: Deps,
): Promise<void> {
  if (deps.native || deps.caches === undefined) return;
  for (const name of [STILLS_CACHE, VIDEOS_CACHE]) {
    const cache = await deps.caches.open(name);
    for (const req of await cache.keys())
      if (!keep.has(new URL(req.url).pathname)) await cache.delete(req);
  }
}

export type MediaFile = { url: string; bytes: number };
export async function mediaUsage(
  storage: CacheStorage,
  files: readonly MediaFile[],
  cacheName: string,
) {
  const cache = await storage.open(cacheName);
  const saved = new Set(
    (await cache.keys()).map((req) => new URL(req.url).pathname),
  );
  let bytes = 0,
    count = 0,
    remaining = 0;
  for (const file of files) {
    if (saved.has(file.url)) {
      bytes += file.bytes;
      count++;
    } else remaining += file.bytes;
  }
  return { bytes, count, remaining };
}

export async function downloadVideos(
  deps: Deps,
  files: readonly MediaFile[],
  signal: AbortSignal,
  progress: (done: number) => void,
) {
  let next = 0,
    done = 0;
  async function worker() {
    while (!signal.aborted) {
      const file = files[next++];
      if (!file) return;
      await cacheVideo(file.url, deps);
      progress(++done);
    }
  }
  await Promise.all(Array.from({ length: IN_FLIGHT }, worker));
}
