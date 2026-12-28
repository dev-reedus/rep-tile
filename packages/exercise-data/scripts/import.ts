// Builds the exercise catalog from the pinned Gym visual dataset.
//   pnpm --filter @reptile/exercise-data generate
// Needs ffmpeg and cwebp. Never run in CI or at build time: the outputs
// (src/generated/*, media/*) are committed. Re-running with the same pin and
// curation converts nothing and changes nothing.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { ATTRIBUTION } from "../src/attribution.ts";
import type { CatalogExercise } from "../src/types.ts";
import { buildCatalog, type Curation, type Source } from "./mapping.ts";

const run = promisify(execFile);

export const PIN = "7455efae41b330c265e7cd4b78dfa848e7ce5ebd";
const REPO = "hasaneyldrm/exercises-dataset";
const LOGGABLE = new Set([
  "weight_reps",
  "bodyweight_reps",
  "assisted_reps",
  "duration",
  "distance_duration",
]);

type Raw = Source & { gif_url: string };
type FileEntry = { source: string; still: string; video: string };
type Report = {
  pin: string;
  counts: { source: number; merged: number; catalog: number; hidden: number };
  files: Record<string, FileEntry>;
  noTwin: string[];
};

const pkg = (p: string) => new URL(`../${p}`, import.meta.url).pathname;
const sha256 = (b: Buffer | string) =>
  createHash("sha256").update(b).digest("hex");
const write = (path: string, data: unknown) => {
  writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
};

async function dataset(): Promise<string> {
  const dir = join(tmpdir(), `reptile-gymvisual-${PIN}`);
  const root = join(dir, `exercises-dataset-${PIN}`);
  if (existsSync(join(root, "data/exercises.json"))) return root;
  mkdirSync(dir, { recursive: true });
  const archive = join(dir, "dataset.tar.gz");
  console.log("Downloading dataset…");
  const res = await fetch(`https://codeload.github.com/${REPO}/tar.gz/${PIN}`);
  if (!res.ok) throw new Error(`Download failed: ${String(res.status)}`);
  writeFileSync(archive, Buffer.from(await res.arrayBuffer()));
  await run("tar", ["-xzf", archive, "-C", dir]);
  return root;
}

/** Converts one GIF; returns the hashed output names (already in media/). */
async function convert(
  gif: string,
  mediaId: string,
  out: string,
  scratch: string,
): Promise<{ still: string; video: string }> {
  const frame = join(scratch, `${mediaId}.png`);
  const webp = join(scratch, `${mediaId}.webp`);
  const mp4 = join(scratch, `${mediaId}.mp4`);
  const quiet = ["-loglevel", "error", "-y"];
  await run("ffmpeg", [...quiet, "-i", gif, "-frames:v", "1", frame]);
  await run("cwebp", [
    "-quiet",
    "-q",
    "82",
    "-metadata",
    "none",
    frame,
    "-o",
    webp,
  ]);
  await run("ffmpeg", [
    ...quiet,
    "-i",
    gif,
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-crf",
    "26",
    "-preset",
    "slow",
    "-threads",
    "1",
    "-movflags",
    "+faststart",
    "-map_metadata",
    "-1",
    "-fflags",
    "+bitexact",
    "-flags:v",
    "+bitexact",
    "-an",
    mp4,
  ]);
  const name = (file: string, ext: string) =>
    `${mediaId}.${sha256(readFileSync(file)).slice(0, 6)}.${ext}`;
  const still = name(webp, "webp");
  const video = name(mp4, "mp4");
  renameSync(webp, join(out, still));
  renameSync(mp4, join(out, video));
  rmSync(frame);
  return { still, video };
}

async function pool<T>(
  items: readonly T[],
  n: number,
  fn: (t: T) => Promise<void>,
) {
  let next = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (next < items.length) {
        const item = items[next++] as T;
        await fn(item);
      }
    }),
  );
}

async function main(): Promise<void> {
  const root = await dataset();
  const sources = JSON.parse(
    readFileSync(join(root, "data/exercises.json"), "utf8"),
  ) as Raw[];
  const curation = JSON.parse(
    readFileSync(pkg("curation/exercises.json"), "utf8"),
  ) as Curation;
  const { exercises, merged } = buildCatalog(sources, curation);
  const byId = new Map(sources.map((s) => [s.media_id, s]));

  const out = pkg("media");
  const generated = pkg("src/generated");
  mkdirSync(out, { recursive: true });
  mkdirSync(generated, { recursive: true });
  const reportPath = join(generated, "report.json");
  const previous: Report | undefined = existsSync(reportPath)
    ? (JSON.parse(readFileSync(reportPath, "utf8")) as Report)
    : undefined;

  const scratch = join(tmpdir(), `reptile-media-${String(process.pid)}`);
  mkdirSync(scratch, { recursive: true });
  const files: Record<string, FileEntry> = {};
  let converted = 0;
  await pool(exercises, availableParallelism(), async (e) => {
    const id = e.media.mediaId;
    const raw = byId.get(id);
    if (raw === undefined) throw new Error(`No source for ${id}`);
    const gif = join(root, raw.gif_url);
    const source = sha256(readFileSync(gif));
    const prev = previous?.files[id];
    if (
      prev?.source === source &&
      existsSync(join(out, prev.still)) &&
      existsSync(join(out, prev.video))
    ) {
      files[id] = prev;
      return;
    }
    files[id] = { source, ...(await convert(gif, id, out, scratch)) };
    converted++;
  });
  rmSync(scratch, { recursive: true, force: true });

  // Drop media nothing references any more.
  const keep = new Set(["NOTICE.md"]);
  for (const f of Object.values(files)) keep.add(f.still).add(f.video);
  for (const f of readdirSync(out)) if (!keep.has(f)) rmSync(join(out, f));

  const catalog: CatalogExercise[] = exercises.map((draft) => {
    // Instructions go to their own per-language files.
    const e: Omit<typeof draft, "steps"> & { steps?: unknown } = { ...draft };
    delete e.steps;
    const f = files[e.media.mediaId];
    if (f === undefined) throw new Error(`No media for ${e.media.mediaId}`);
    return {
      ...e,
      media: {
        ...e.media,
        still: f.still,
        video: f.video,
        videoBytes: statSync(join(out, f.video)).size,
      },
    };
  });
  // RepTile's original barbell movement has no equivalent in the media dataset.
  const hip: CatalogExercise = {
    id: "01a279ae-5bde-75eb-b164-f61cdfab5f65",
    slug: "hip-thrust",
    names: { en: "Hip thrust", it: "Hip thrust" },
    aliases: {
      en: ["Barbell hip thrust"],
      it: ["Ponte per glutei con bilanciere"],
    },
    primary: ["glutes"],
    secondary: ["hamstrings"],
    equipment: "barbell",
    tracking: "weight_reps",
    unmappedMuscles: [],
    defaultRestSec: 120,
  };
  const cues = {
    en: [
      "Upper back on the bench, bar over your hips",
      "Feet flat, shins vertical at the top",
      "Drive your hips up, chin tucked",
      "Squeeze your glutes at the top, don't arch your back",
    ],
    it: [
      "Parte alta della schiena sulla panca, bilanciere sulle anche",
      "Piedi a terra, tibie verticali in alto",
      "Spingi le anche in alto, mento verso il petto",
      "Stringi i glutei in alto senza inarcare la schiena",
    ],
  };
  catalog.push(hip);
  catalog.sort((a, b) => a.names.en.localeCompare(b.names.en, "en"));
  write(join(generated, "catalog.json"), catalog);
  // RepTile's own steps, for the exercises the dataset doesn't have.
  const master = JSON.parse(
    readFileSync(join(generated, "movekit.json"), "utf8"),
  ) as Record<string, { id: string }>;
  const own = Object.entries(
    JSON.parse(
      readFileSync(pkg("curation/instructions.json"), "utf8"),
    ) as Record<string, Record<"en" | "it", string[]>>,
  ).map(([slug, text]) => {
    const id = master[slug]?.id;
    if (id === undefined) throw new Error(`Unknown exercise ${slug}`);
    return { id, text };
  });
  for (const lang of ["en", "it"] as const)
    write(join(generated, `instructions.${lang}.json`), {
      ...Object.fromEntries(exercises.map((e) => [e.id, e.steps[lang]])),
      [hip.id]: cues[lang],
      ...Object.fromEntries(own.map((e) => [e.id, e.text[lang]])),
    });
  const oldSeed = JSON.parse(
    readFileSync(pkg("scripts/fixtures/old-seed.json"), "utf8"),
  ) as { slug: string; twin: string | null }[];
  const sortedFiles = Object.fromEntries(
    Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1)),
  );
  const report: Report = {
    pin: PIN,
    counts: {
      source: sources.length,
      merged: merged.length,
      catalog: catalog.length,
      hidden: catalog.filter((e) => !LOGGABLE.has(e.tracking)).length,
    },
    files: sortedFiles,
    noTwin: oldSeed.filter((o) => o.twin === null).map((o) => o.slug),
  };
  write(reportPath, report);
  writeFileSync(
    join(out, "NOTICE.md"),
    `# Exercise media\n\nThe images and animations in this folder are not covered by RepTile's MIT licence.\n\n${ATTRIBUTION}\n`,
  );
  console.log(
    `${String(catalog.length)} exercises (${String(report.counts.hidden)} hidden), ${String(converted)} converted`,
  );
}

await main();
