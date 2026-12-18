import { describe, expect, it, vi } from "vitest";
import { makeStillPacks } from "../../build/stillPacks.ts";
import { prefetchStills, STILLS_CACHE } from "./prefetchStills.ts";

function setup() {
  const files = Array.from(
    { length: 160 },
    (_, i) => `image-${String(i)}.webp`,
  );
  const read = (file: string) => Buffer.from("data:" + file);
  const packs = makeStillPacks(files, read);
  const urls = files.map((file) => "/media/exercises/" + file);
  const store = new Map<string, Response>();
  const cache = {
    keys: () =>
      Promise.resolve(
        [...store.keys()].map(
          (path) => new Request("https://example.test" + path),
        ),
      ),
    put: (path: string, response: Response) => {
      store.set(path, response);
      return Promise.resolve();
    },
  };
  const caches = {
    open: (name: string) => {
      expect(name).toBe(STILLS_CACHE);
      return Promise.resolve(cache);
    },
  } as unknown as CacheStorage;
  const fetch = vi.fn((url: string, init: RequestInit) => {
    const part = packs.find((p) => p.index.url === url);
    expect(init).toMatchObject({
      cache: "no-store",
      priority: "low",
      integrity: part?.index.integrity,
    });
    return Promise.resolve(
      part
        ? new Response(new Uint8Array(part.bytes))
        : new Response(null, { status: 404 }),
    );
  });
  const load = vi.fn(() => Promise.resolve(packs.map((p) => p.index)));
  const run = () =>
    prefetchStills(urls, { caches, fetch, native: false }, load);
  return { files, urls, store, fetch, load, packs, run, read };
}

describe("thumbnail packs", () => {
  it("reconstructs the original images in eight requests and skips a warm cache", async () => {
    const { files, urls, store, fetch, load, run } = setup();
    await run();
    expect(fetch).toHaveBeenCalledTimes(8);
    expect(store.size).toBe(files.length);
    for (const [i, url] of urls.entries()) {
      const image = store.get(url);
      expect(image?.headers.get("Content-Type")).toBe("image/webp");
      expect(await image?.text()).toBe("data:" + String(files[i]));
    }
    await run();
    expect(load).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(8);
  });
  it("retries only the failed or truncated parts on the next launch", async () => {
    const { store, fetch, run, files, packs } = setup();
    fetch
      .mockRejectedValueOnce(Error("offline"))
      .mockResolvedValueOnce(new Response("truncated"));
    await run();
    expect(store.size).toBe(
      files.length -
        packs.slice(0, 2).reduce((n, p) => n + p.index.entries.length, 0),
    );
    fetch.mockClear();
    await run();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(store.size).toBe(files.length);
  });
  it("keeps unchanged packs stable across input order and individual edits", () => {
    const { files, read, packs } = setup();
    const changed = makeStillPacks(files.reverse(), (name) =>
      name === "image-4.webp" ? Buffer.from("other") : read(name),
    );
    expect(
      changed.filter((p, i) => p.index.url !== packs[i]?.index.url),
    ).toHaveLength(1);
  });
});
