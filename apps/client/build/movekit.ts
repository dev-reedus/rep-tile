import { createHash } from "node:crypto";
import { copyFileSync, lstatSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";
import type { CatalogExercise, Instructions } from "@reptile/exercise-data";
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

/**
 * Official builds only: swaps the bundled instruction files for the licensed
 * MoveKit steps, which describe the clips shown. Retired exercises, still used
 * by old workouts, keep their public steps.
 */
export function moveKitInstructions(dir: string): Plugin {
  const readGuidance = (key: string) =>
    JSON.parse(readFileSync(join(dir, key + ".json"), "utf8")) as Record<
      string,
      Record<string, string[]>
    >;
  const steps = readGuidance("instructions");
  const mistakes = readGuidance("mistakes");
  return {
    name: "reptile-movekit-instructions",
    enforce: "pre",
    load(id) {
      const file = id.split("?")[0] ?? "";
      const tips = /\/features\/exercises\/mistakes\.(en|it)\.json$/.exec(
        file,
      )?.[1];
      const lang =
        tips ??
        /\/exercise-data\/src\/generated\/instructions\.(\w+)\.json$/.exec(
          file,
        )?.[1];
      if (lang === undefined) return null;
      const all: Record<string, readonly string[]> = {
        ...(JSON.parse(readFileSync(file, "utf8")) as Instructions),
      };
      for (const [slug, exercise] of Object.entries(catalog)) {
        const own = (tips ? mistakes : steps)[lang]?.[slug];
        if (!own?.length)
          throw Error(
            `Missing MoveKit ${tips ? "mistakes" : "instructions"} (${lang}): ${slug}`,
          );
        all[exercise.id] = own;
      }
      return JSON.stringify(all);
    },
  };
}
