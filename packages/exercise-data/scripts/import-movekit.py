"""Prepare licensed assets locally. Run pnpm movekit:import [archive.zip]."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

PRIVATE = Path(__file__).resolve().parents[3] / "private" / "movekit"
OUT = PRIVATE / "optimized"
PROFILE = "320p30-crf23-medium-webp85-v1"


def run(*args):
    return subprocess.check_output(args, stdin=subprocess.DEVNULL)


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def prepare(archive, slug, old):
    with ZipFile(archive) as source:
        raw = source.read(slug + ".mp4")
    fingerprint = sha256(raw).hexdigest()
    if old and old["source"] == fingerprint and all(
        (OUT / old[k]).is_file() and digest(OUT / old[k]) == old[k + "Hash"]
        for k in ("video", "still")
    ):
        return old
    with TemporaryDirectory(dir=OUT) as work:
        base = Path(work)
        original = base / "source.mp4"
        original.write_bytes(raw)
        video = base / "clip.mp4"
        still = base / "poster.webp"
        run("ffmpeg", "-v", "error", "-xerror", "-threads", "2", "-i", original,
            "-filter_threads", "1", "-map", "0:v:0", "-an",
            "-vf", "fps=30,scale=-2:320:flags=lanczos", "-pix_fmt", "yuv420p",
            "-c:v", "libx264", "-threads", "2", "-preset", "medium", "-crf", "23",
            "-movflags", "+faststart", video,
            "-map", "0:v:0", "-frames:v", "1", "-vf", "scale=-2:320:flags=lanczos",
            "-threads", "1", base / "poster.png")
        run("magick", base / "poster.png", "-quality", "85", still)
        meta = json.loads(run("ffprobe", "-v", "error", "-show_streams", "-of", "json", video))
        stream, = meta["streams"]
        size = f"{stream['width']}x320".encode()
        if (stream["height"] != 320 or stream["codec_name"] != "h264"
                or stream["r_frame_rate"] != "30/1" or float(stream["duration"]) <= 0
                or run("magick", "identify", "-format", "%wx%h", still) != size):
            raise ValueError(f"Unexpected output for {slug}")
        row = dict(source=fingerprint, width=stream["width"], height=320,
                   duration=float(stream["duration"]), videoBytes=video.stat().st_size)
        for key, path in (("video", video), ("still", still)):
            checksum = digest(path)
            name = checksum[:24] + path.suffix
            path.replace(OUT / name)
            row[key] = name
            row[key + "Hash"] = checksum
        return row


def write_instructions(folder, slugs):
    """Extract the English and Italian steps from the metadata download."""
    english = json.loads((folder / "metadata.json").read_text("utf-8"))
    italian = json.loads((folder / "i18n" / "it.json").read_text("utf-8"))["exercises"]
    for field, filename in (("instructions", "instructions.json"), ("commonMistakes", "mistakes.json")):
        write_guidance(english, italian, slugs, field, filename)


def write_guidance(english, italian, slugs, field, filename):
    steps = {
        lang: {row["slug"]: row[field] for row in rows}
        for lang, rows in (("en", english), ("it", italian))
    }
    for lang, rows in steps.items():
        missing = [s for s in slugs if not rows.get(s) or not all(
            isinstance(x, str) and x.strip() for x in rows[s])]
        if missing:
            raise ValueError(f"No {lang} {field} for: {', '.join(missing)}")
    with TemporaryDirectory(dir=OUT) as work:
        temp = Path(work) / filename
        temp.write_text(json.dumps(
            {lang: {s: rows[s] for s in slugs} for lang, rows in steps.items()},
            ensure_ascii=False, indent=2) + "\n", "utf-8")
        temp.replace(OUT / filename)
    print(f"Prepared {field} for {len(slugs)} exercises")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", nargs="?", type=Path,
                        default=PRIVATE / "complete-exercise-library.zip")
    parser.add_argument("--metadata", type=Path, default=PRIVATE / "metadata",
                        help="folder of the MoveKit metadata download")
    args = parser.parse_args()
    if not (args.metadata / "metadata.json").is_file():
        parser.error(f"Put the MoveKit metadata download in {args.metadata}")
    with ZipFile(args.archive) as source:
        names = [name for name in source.namelist() if name.lower().endswith(".mp4")]
        if not names or len(set(names)) != len(names) or not all(
            re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*\.mp4", n) for n in names
        ):
            parser.error("Expected unique top-level MoveKit MP4 filenames")
        slugs = sorted(n[:-4] for n in names)
    OUT.mkdir(parents=True, exist_ok=True)
    write_instructions(args.metadata, slugs)
    manifest = OUT / "manifest.json"
    previous = json.loads(manifest.read_text()) if manifest.exists() else {}
    old = previous.get("clips", {}) if previous.get("profile") == PROFILE else {}
    clips = {}
    print(f"Preparing {len(slugs)} MoveKit clips", flush=True)
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = pool.map(lambda s: prepare(args.archive, s, old.get(s)), slugs)
        for slug, result in zip(slugs, results):
            clips[slug] = result
            if len(clips) % 100 == 0:
                print(len(clips), flush=True)
    with TemporaryDirectory(dir=OUT) as work:
        temp = Path(work) / "manifest.json"
        temp.write_text(json.dumps(dict(profile=PROFILE, clips=clips), indent=2) + "\n")
        temp.replace(manifest)
    print(f"Prepared {len(clips)} clips in {OUT}")


if __name__ == "__main__":
    main()
