import {
  CATALOG,
  CATALOG_BY_ID,
  OFFICIAL,
  canonicalId,
  type CatalogExercise,
} from "@reptile/exercise-data";
import { useSyncExternalStore } from "react";
import { z } from "zod";
import type { Language } from "../i18n/language.ts";

const api = "/api/v1/exercises/";
const manifestUrl = api + "media/manifest";
const cacheName = "exercise-guidance-v1";
export const hostedMedia =
  !OFFICIAL &&
  typeof document !== "undefined" &&
  document.querySelector<HTMLMetaElement>('meta[name="reptile-media"]')
    ?.content === "movekit";
const jsonName = z.string().regex(/^[a-f0-9]{24}\.json$/);
const size = z.number().int().positive();
const schema = z.object({
  schema: z.literal(1),
  version: z.string().regex(/^[a-f0-9]{24}$/),
  guidance: z.object({ en: jsonName, it: jsonName }),
  clips: z.record(
    z.string(),
    z.object({
      video: z.string().regex(/^[a-f0-9]{24}\.mp4$/),
      still: z.string().regex(/^[a-f0-9]{24}\.webp$/),
      videoBytes: size,
      stillBytes: size,
    }),
  ),
});
const lines = z.record(z.string(), z.array(z.string().min(1)).min(1));
const guidanceSchema = z.object({ instructions: lines, mistakes: lines });
export type Release = z.infer<typeof schema>;
export function parseRelease(raw: unknown) {
  const release = schema.parse(raw);
  if (!CATALOG.every((e) => release.clips[e.id]))
    throw Error("Incomplete media manifest");
  return release;
}
export function mediaFor(
  id: string,
  release: Release | null,
): CatalogExercise["media"] {
  const key = canonicalId(id);
  if (!release) return hostedMedia ? undefined : CATALOG_BY_ID.get(key)?.media;
  const clip = release.clips[key];
  if (!clip) return undefined;
  return {
    ...clip,
    mediaId: key,
    provider: "movekit",
    video: "movekit/" + clip.video,
    still: "movekit/" + clip.still,
  };
}

async function cache() {
  try {
    return await window.caches.open(cacheName);
  } catch {
    return undefined;
  }
}
async function request(url: string) {
  const response = await fetch(url, {
    cache: "no-store",
    credentials: "omit",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error("Unavailable media");
  return response;
}
async function readGuidance(release: Release, lang: Language) {
  const url = api + "guidance/" + release.guidance[lang];
  const storage = await cache();
  const hit = await storage?.match(url).catch(() => undefined);
  const response = hit ?? (await request(url));
  const data = guidanceSchema.parse(await response.clone().json());
  if (!CATALOG.every((e) => data.instructions[e.id] && data.mistakes[e.id]))
    throw Error("Incomplete guidance");
  if (!hit && storage) {
    try {
      await storage.put(url, response);
      // Retain both languages of the current release and the manifest.
      const keep = new Set(
        Object.values(release.guidance).map((name) => api + "guidance/" + name),
      );
      for (const entry of await storage.keys()) {
        const path = new URL(entry.url).pathname;
        if (path.startsWith(api + "guidance/") && !keep.has(path))
          await storage.delete(entry);
      }
    } catch {
      /* Quota failures cannot prevent viewing downloaded guidance. */
    }
  }
  return data;
}

function createStore() {
  let current: Release | null = null;
  const listeners = new Set<() => void>();
  const pending = new Map<string, ReturnType<typeof readGuidance>>();
  function publish(release: Release) {
    if (current?.version === release.version) return;
    current = release;
    pending.clear();
    for (const listener of listeners) listener();
  }
  let loading = false;
  async function refresh() {
    if (loading || !hostedMedia) return;
    loading = true;
    try {
      const storage = await cache();
      if (!current) {
        const hit = await storage?.match(manifestUrl).catch(() => undefined);
        if (hit)
          try {
            publish(parseRelease(await hit.json()));
          } catch {
            /* Retry from the network. */
          }
      }
      const response = await request(manifestUrl);
      const next = parseRelease(await response.clone().json());
      if (current?.version === next.version) return;
      publish(next);
      await storage?.put(manifestUrl, response).catch(() => undefined);
    } catch {
      /* Keep the last complete release. The diary never waits for media. */
    } finally {
      loading = false;
    }
  }
  return {
    refresh,
    snapshot: () => current,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    guidance: (release: Release, lang: Language) => {
      const key = release.guidance[lang];
      let job = pending.get(key);
      if (!job) {
        job = readGuidance(release, lang).catch((error: unknown) => {
          pending.delete(key);
          throw error;
        });
        pending.set(key, job);
      }
      return job;
    },
  };
}
export const mediaStore = createStore();
export function useRelease() {
  return useSyncExternalStore(mediaStore.subscribe, mediaStore.snapshot);
}
