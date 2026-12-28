import { createHash } from "node:crypto";
import { copyFileSync, lstatSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { CatalogExercise } from "@reptile/exercise-data";
import catalog from "../../../packages/exercise-data/src/generated/movekit.json" with { type: "json" };

type Clip = {
  video: string;
  still: string;
  videoHash: string;
  stillHash: string;
  videoBytes: number;
};

// Never spread manifest fields into the app or recursively copy the private directory.
export function readMoveKit(dir: string) {
  const { clips } = JSON.parse(
    readFileSync(join(dir, "manifest.json"), "utf8"),
  ) as { clips: Record<string, Clip> };
  const files = new Set<string>();
  const media: Record<string, NonNullable<CatalogExercise["media"]>> = {};
  function verify(name: string, hash: string, extension: string) {
    if (!/^[a-f0-9]{64}$/.test(hash) || name !== hash.slice(0, 24) + extension)
      throw Error("Invalid MoveKit asset name");
    const path = join(dir, name);
    if (!lstatSync(path).isFile())
      throw Error("Expected a regular file: " + name);
    const bytes = readFileSync(path);
    if (
      !bytes.length ||
      createHash("sha256").update(bytes).digest("hex") !== hash
    )
      throw Error("Corrupt MoveKit asset: " + name);
    files.add(name);
    return bytes.length;
  }
  for (const slug of Object.keys(catalog)) {
    const clip = clips[slug];
    if (!clip) throw Error("Missing MoveKit exercise: " + slug);
    const videoBytes = verify(clip.video, clip.videoHash, ".mp4");
    const stillBytes = verify(clip.still, clip.stillHash, ".webp");
    if (videoBytes !== clip.videoBytes)
      throw Error("Wrong MoveKit size: " + slug);
    media[slug] = {
      provider: "movekit",
      mediaId: "movekit:" + slug,
      video: clip.video,
      still: clip.still,
      videoBytes,
      stillBytes,
    };
  }
  return {
    dir,
    files: files as ReadonlySet<string>,
    media,
    copyTo(out: string) {
      mkdirSync(out, { recursive: true });
      for (const name of files) copyFileSync(join(dir, name), join(out, name));
    },
  };
}
