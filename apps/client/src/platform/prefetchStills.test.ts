import { describe, expect, it, vi } from "vitest";
import {
  downloadVideos,
  cacheVideo,
  pruneMediaCaches,
  prefetchStills,
  STILLS_CACHE,
  VIDEOS_CACHE,
} from "./prefetchStills.ts";

function fakeCaches(cached: string[] = [], name = STILLS_CACHE) {
  const store = new Map<string, Response>(
    cached.map((u) => [u, new Response("x")]),
  );
  const cache = {
    keys: () =>
      Promise.resolve(
        [...store.keys()].map(
          (path) => new Request("https://example.test" + path),
        ),
      ),
    match: (u: string) => Promise.resolve(store.get(u)),
    put: (u: string, r: Response) => {
      store.set(u, r);
      return Promise.resolve();
    },
  };
  const open = vi.fn((n: string) => {
    expect(n).toBe(name);
    return Promise.resolve(cache as unknown as Cache);
  });
  return { caches: { open } as unknown as CacheStorage, store };
}

describe("prefetchStills", () => {
  it("fetches at most four at a time and stores each", async () => {
    let inFlight = 0;
    let peak = 0;
    const fetch = vi.fn(async () => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, 1));
      inFlight--;
      return new Response("img");
    });
    const { caches, store } = fakeCaches();
    const urls = Array.from(
      { length: 20 },
      (_, i) => `/media/exercises/${String(i)}.webp`,
    );
    await prefetchStills(urls, { caches, fetch, native: false });
    expect(peak).toBe(4);
    expect(fetch).toHaveBeenCalledTimes(20);
    expect(store.size).toBe(20);
  });

  it("skips stills already cached, so a later launch resumes", async () => {
    const fetch = vi.fn(() => Promise.resolve(new Response("img")));
    const { caches } = fakeCaches(["/media/exercises/a.webp"]);
    await prefetchStills(
      ["/media/exercises/a.webp", "/media/exercises/b.webp"],
      {
        caches,
        fetch,
        native: false,
      },
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(
      "/media/exercises/b.webp",
      expect.anything(),
    );
  });

  it("keeps going after a failed fetch and does not store errors", async () => {
    const fetch = vi.fn((u: string) =>
      u.includes("bad")
        ? Promise.reject(new Error("offline"))
        : u.includes("404")
          ? Promise.resolve(new Response("", { status: 404 }))
          : Promise.resolve(new Response("img")),
    );
    const { caches, store } = fakeCaches();
    await prefetchStills(
      [
        "/media/exercises/bad.webp",
        "/media/exercises/404.webp",
        "/media/exercises/ok.webp",
      ],
      { caches, fetch, native: false },
    );
    expect([...store.keys()]).toEqual(["/media/exercises/ok.webp"]);
  });

  it("does nothing on native (the stills ship in the app) or without Cache Storage", async () => {
    const fetch = vi.fn();
    const { caches } = fakeCaches();
    await prefetchStills(["/media/exercises/a.webp"], {
      caches,
      fetch,
      native: true,
    });
    await prefetchStills(["/media/exercises/a.webp"], {
      caches: undefined,
      fetch,
      native: false,
    });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("cacheVideo", () => {
  it("stores the whole file once, so range requests can be served offline", async () => {
    const fetch = vi.fn(() => Promise.resolve(new Response("mp4")));
    const { caches, store } = fakeCaches([], VIDEOS_CACHE);
    await cacheVideo("/media/exercises/a.mp4", {
      caches,
      fetch,
      native: false,
    });
    await cacheVideo("/media/exercises/a.mp4", {
      caches,
      fetch,
      native: false,
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect([...store.keys()]).toEqual(["/media/exercises/a.mp4"]);
  });

  it("does nothing on native or when the fetch fails", async () => {
    const fetch = vi.fn(() => Promise.reject(new Error("offline")));
    const { caches, store } = fakeCaches([], VIDEOS_CACHE);
    await cacheVideo("/media/exercises/a.mp4", { caches, fetch, native: true });
    expect(fetch).not.toHaveBeenCalled();
    await cacheVideo("/media/exercises/a.mp4", {
      caches,
      fetch,
      native: false,
    });
    expect(store.size).toBe(0);
  });
});

describe("pruneMediaCaches", () => {
  it("drops cached media the current catalog no longer uses", async () => {
    const stores = new Map<string, Map<string, Response>>([
      [
        STILLS_CACHE,
        new Map([
          ["http://x/media/exercises/old.webp", new Response()],
          ["http://x/media/exercises/a.webp", new Response()],
        ]),
      ],
      [
        VIDEOS_CACHE,
        new Map([["http://x/media/exercises/old.mp4", new Response()]]),
      ],
    ]);
    const caches = {
      open: (n: string) => {
        const m = stores.get(n) ?? new Map<string, Response>();
        return Promise.resolve({
          keys: () => Promise.resolve([...m.keys()].map((u) => new Request(u))),
          delete: (r: Request) => Promise.resolve(m.delete(r.url)),
        } as unknown as Cache);
      },
    } as unknown as CacheStorage;
    await pruneMediaCaches(new Set(["/media/exercises/a.webp"]), {
      caches,
      fetch: vi.fn(),
      native: false,
    });
    expect([...(stores.get(STILLS_CACHE)?.keys() ?? [])]).toEqual([
      "http://x/media/exercises/a.webp",
    ]);
    expect(stores.get(VIDEOS_CACHE)?.size).toBe(0);
  });
});

it("bulk downloads skip cached files and never store a partial video", async () => {
  const { caches, store } = fakeCaches(["/a"], VIDEOS_CACHE);
  const fetch = vi.fn((url: string) =>
    Promise.resolve(new Response("x", { status: url === "/b" ? 206 : 200 })),
  );
  await downloadVideos(
    { caches, native: false, fetch },
    ["/a", "/b", "/c"].map((url) => ({ url, bytes: 1 })),
    new AbortController().signal,
    vi.fn(),
  );
  expect(fetch).toHaveBeenCalledTimes(2);
  expect([...store.keys()]).toEqual(["/a", "/c"]);
});
