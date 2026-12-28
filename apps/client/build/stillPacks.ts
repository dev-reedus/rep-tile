import { createHash } from "node:crypto";
import { CATALOG } from "@reptile/exercise-data";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";
import type { StillPack } from "../src/platform/prefetchStills.ts";

// This build module runs in Node, where CATALOG uses only matched public files.
export const publicMedia = new Set([
  "NOTICE.md",
  ...CATALOG.flatMap(({ media }) => (media ? [media.video, media.still] : [])),
]);

type Part = { index: StillPack; bytes: Buffer };

// Stable buckets keep one addition from shifting every following image.
export function makeStillPacks(
  files: readonly string[],
  read: (file: string) => Buffer,
): Part[] {
  const groups = Array.from({ length: 8 }, () => new Array<string>());
  for (const name of [...files].sort()) {
    const bucket =
      createHash("sha256").update(name).digest().readUInt8(0) % groups.length;
    groups[bucket]?.push(name);
  }
  return groups
    .filter((group) => group.length > 0)
    .map((group) => {
      const entries: StillPack["entries"] = [];
      let offset = 0;
      const bytes = Buffer.concat(
        group.map((name) => {
          const image = read(name);
          entries.push(["/media/exercises/" + name, offset, image.length]);
          offset += image.length;
          return image;
        }),
      );
      const hash = createHash("sha256").update(bytes).digest();
      return {
        bytes,
        index: {
          url:
            "/media/exercises/stills-" +
            hash.toString("hex").slice(0, 20) +
            ".bin",
          integrity: "sha256-" + hash.toString("base64"),
          entries,
        },
      };
    });
}

export function stillPacks(media: string | null): Plugin {
  const id = "virtual:exercise-still-packs";
  let native = false;
  let dev = false;
  let parts: Part[] | undefined;
  function getParts() {
    if (!media) return [];
    return (parts ??= makeStillPacks(
      Array.from(publicMedia).filter((name) => name.endsWith(".webp")),
      (file) => readFileSync(join(media, file)),
    ));
  }
  return {
    name: "reptile-still-packs",
    configResolved(config) {
      native = config.mode === "native";
      dev = config.command === "serve";
    },
    resolveId(source) {
      if (source === id) return "\0" + id;
    },
    load(source) {
      if (source !== "\0" + id) return;
      const total = getParts().reduce(
        (sum, part) => sum + part.bytes.length,
        0,
      );
      const header = "export const totalBytes = " + String(total) + "; ";
      if (native) return header + "export default []";
      const index = getParts().map(({ index, bytes }) => {
        if (!dev)
          this.emitFile({
            type: "asset",
            fileName: index.url.slice(1),
            source: bytes,
          });
        return index;
      });
      return header + "export default " + JSON.stringify(index);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith("/media/exercises/stills-")) {
          next();
          return;
        }
        const pack = getParts().find((p) => p.index.url === req.url);
        if (!pack) {
          next();
          return;
        }
        res.setHeader("Content-Type", "application/octet-stream");
        res.end(pack.bytes);
      });
    },
  };
}
