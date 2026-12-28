"""Prepare, verify and publish versioned MoveKit data independently of the web image."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import os
import re
import subprocess
import sys
import tempfile
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "src"
PRIVATE = HERE.parents[2] / "private/movekit"
OPT = PRIVATE / "optimized"
STAGE = PRIVATE / "web"
REPORT = PRIVATE / "update-report.json"


def encoded(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()


def read(path, default=None):
    if default is not None and not path.exists():
        return default
    return json.loads(path.read_bytes())


def save(path, data):
    path.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        tmp.write(data)
    os.replace(tmp.name, path)


def inspect_pack(archive, folder, catalog):
    """Compare by slug, never by position, display name or filename ordering."""
    rows = {"en": read(folder / "metadata.json"), "it": read(folder / "i18n/it.json")["exercises"]}
    with ZipFile(archive) as source:
        names = [name[:-4] for name in source.namelist() if name.lower().endswith(".mp4")]
    errors = []
    if not names or len(set(names)) != len(names) or any(
            not re.fullmatch("[a-z0-9]+(?:-[a-z0-9]+)*", s) for s in names):
        errors.append("Expected unique top-level video slugs")
    snapshot = {}
    for lang, items in rows.items():
        data = {x["slug"]: x for x in items}
        if len(data) != len(items):
            errors.append("Duplicate slugs in " + lang)
        for slug in sorted(set(data) ^ set(names)):
            errors.append(f"{slug}: missing {lang} metadata or matching MP4")
        for slug, row in data.items():
            for field in ("instructions", "commonMistakes"):
                value = row.get(field)
                if not isinstance(value, list) or not value or not all(isinstance(s, str) and s.strip() for s in value):
                    errors.append(f"{slug}: invalid {lang} {field}")
            if not isinstance(row.get("name"), str) or not row["name"].strip():
                errors.append(f"{slug}: missing {lang} name")
            snapshot.setdefault(slug, {}).update({
                lang + "." + key: sha256(encoded(value)).hexdigest() for key, value in row.items()
                if key not in ("posterFile", "videoFile", "printPosterFile")})
    for slug, item in catalog.items():
        snapshot.setdefault(slug, {})["catalog.tracking"] = item["tracking"]
    return set(names), snapshot, errors


def differences(before, after):
    return {slug: fields for slug in sorted(before.keys() & after.keys())
            if (fields := sorted(k for k in before[slug].keys() | after[slug].keys()
                                 if before[slug].get(k) != after[slug].get(k)))}


def update(args):
    # A failed import must not accidentally leave an old candidate selected.
    save(REPORT, encoded({"errors": ["Update incomplete"]}))
    catalog = read(DATA / "generated/movekit.json")
    slugs, snapshot, errors = inspect_pack(args.archive, args.metadata, catalog)
    family = {s for group in read(DATA / "families.json") for s in group["slugs"]}
    own = read(DATA.parent / "curation/instructions.json")
    variants = read(DATA / "variants.json")
    public = read(DATA / "generated/catalog.json")
    legacy = {row["id"] for row in public if row.get("media")}
    new = slugs - catalog.keys()
    removed = catalog.keys() - slugs
    public_media = {row["slug"] for row in public if row.get("media")}
    if len({item["id"] for item in catalog.values()}) != len(catalog):
        errors.append("Duplicate catalog ID")
    for slug, target in variants.items():
        if target not in public_media or slug not in catalog:
            errors.append(f"{slug}: invalid public variant {target}")
    for lang in ("en", "it"):
        bundled = read(DATA / "generated" / ("instructions."+lang+".json"))
        for slug, item in catalog.items():
            if not bundled.get(item["id"]):
                errors.append(f"{slug}: missing bundled instructions in {lang}")
    missing = {s for s in slugs if s not in catalog or catalog[s]["id"] not in legacy}
    baseline = read(PRIVATE / "last-review.json", {})
    previous = read(OPT / "manifest.json", {}).get("clips", {})
    if new or removed:
        # Even a blocked catalog update should identify changed existing clips.
        with ZipFile(args.archive) as source:
            changed = sorted(s for s in slugs & previous.keys()
                             if sha256(source.read(s+".mp4")).hexdigest() != previous[s]["source"])
    else:
        changed = []
    report = dict(updatedAnimations=changed, added=sorted(new), removed=sorted(removed), errors=errors,
                  familyReview=sorted(new-family), publicMediaReview=sorted(missing-variants.keys()),
                  publicInstructionsReview=sorted(missing-own.keys()-{"barbell-hip-thrust"}),
                  metadataBaseline=bool(baseline), metadataChanges=differences(baseline, snapshot))
    save(REPORT, json.dumps(report, indent=2).encode())
    print(f"Catalog {len(catalog)} → {len(slugs)} · {len(new)} added · {len(removed)} removed · "
          f"{len(new-family)} family reviews · {len(report['publicMediaReview'])} public media reviews")
    if errors or new or removed or report["publicMediaReview"] or report["publicInstructionsReview"]:
        raise ValueError(f"Catalog review required (+{len(new)} -{len(removed)}, {len(errors)} errors). See {REPORT}")
    old_text = {key: read(OPT / (key+".json"), {}) for key in ("instructions", "mistakes")}
    subprocess.run([sys.executable, HERE / "import-movekit.py", args.archive, "--metadata", args.metadata], check=True)
    clips = read(OPT / "manifest.json")["clips"]
    report["updatedAnimations"] = sorted(s for s in clips if clips[s]["source"] != previous.get(s, {}).get("source"))
    objects = STAGE / "objects"
    objects.mkdir(parents=True, exist_ok=True)
    manifest = dict(schema=1, clips={}, guidance={})
    for slug, exercise in catalog.items():
        clip = clips[slug]
        row = {}
        for key, ext in (("video", ".mp4"), ("still", ".webp")):
            name = clip[key]
            if not re.fullmatch(r"[a-f0-9]{24}", name[:-len(ext)]) or not name.endswith(ext):
                raise ValueError("Invalid media filename")
            raw = (OPT / name).read_bytes()
            if sha256(raw).hexdigest() != clip[key+"Hash"] or not name.startswith(clip[key+"Hash"][:24]):
                raise ValueError(f"Corrupt asset for {slug}")
            if not (objects / name).exists() or (objects / name).read_bytes() != raw:
                save(objects / name, raw)
            row[key] = name
            row[key+"Bytes"] = len(raw)
        manifest["clips"][exercise["id"]] = row
    text = {key: read(OPT / (key+".json")) for key in old_text}
    for lang in ("en", "it"):
        localized = {}
        for key in text:
            values = text[key][lang]
            report[lang+"."+key] = sorted(s for s in slugs if values[s] != old_text[key].get(lang, {}).get(s))
            localized[key] = {catalog[s]["id"]: values[s] for s in slugs}
        raw = encoded(localized)
        name = sha256(raw).hexdigest()[:24]+".json"
        save(objects/name, raw)
        manifest["guidance"][lang] = name
    version = sha256(encoded(manifest)).hexdigest()[:24]
    manifest["version"] = version
    save(STAGE / "releases" / (version+".json"), encoded(manifest))
    report["version"] = version
    save(PRIVATE / "reviews" / (version+".json"), json.dumps(report, indent=2).encode())
    save(PRIVATE / "last-review.json", encoded(snapshot))
    save(REPORT, json.dumps(report, indent=2).encode())
    print(f"Ready {version} · {len(slugs)} exercises · {len(report['updatedAnimations'])} changed videos · "
          f"{len(report['metadataChanges'])} changed metadata rows\nReview {REPORT}")


def deploy(args):
    report = read(REPORT, {})
    version = args.rollback or report.get("version")
    if not version or not re.fullmatch("[0-9a-f]{24}", version):
        raise ValueError("No valid candidate. Run pnpm movekit:update and check the report.")
    helper = HERE / "activate-movekit.py"
    if args.rollback:
        files = []
    else:
        manifest = read(STAGE/"releases"/(version+".json"))
        if set(manifest["clips"]) != {e["id"] for e in read(DATA/"generated/movekit.json").values()}:
            raise ValueError("Catalog changed. Run movekit:update again.")
        files = subprocess.check_output([sys.executable, helper, STAGE, version, "--list"], text=True).splitlines()
    print(f"Release {version} · {len(files)} candidate files (unchanged files skipped)", flush=True)
    if args.dry_run:
        return
    if args.local:
        target = args.local.resolve()
        if target == STAGE.resolve() or target == PRIVATE.resolve() or target == OPT.resolve():
            raise ValueError("Use a separate test directory")
        for name in files:
            dest = target / name
            raw = (STAGE / name).read_bytes()
            if not dest.exists() or dest.read_bytes() != raw:
                save(dest, raw)
                dest.chmod(0o644)
        subprocess.run([sys.executable, helper, target, version], check=True)
        return
    host = os.getenv("REPTILE_SSH_TARGET", "")
    directory = os.getenv("REPTILE_MOVEKIT_DIR", "")
    if not re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9_.@-]*", host) or not re.fullmatch(
            r"/[a-zA-Z0-9_][a-zA-Z0-9_./-]*", directory) or ".." in directory.split("/"):
        raise ValueError("Set REPTILE_SSH_TARGET and an absolute REPTILE_MOVEKIT_DIR in your shell")
    if files:
        subprocess.run(["ssh", host, "mkdir", "-p", directory], check=True)
        subprocess.run(["rsync", "-rc", "--files-from=-",
                        str(STAGE)+"/", host+":"+directory+"/"], input="\n".join(files)+"\n", text=True, check=True)
    subprocess.run(["ssh", host, "python3", "-", directory, version], input=helper.read_bytes(), check=True)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    sub = cli.add_subparsers(required=True)
    prepare = sub.add_parser("update")
    prepare.add_argument("archive", nargs="?", type=Path, default=PRIVATE/"complete-exercise-library.zip")
    prepare.add_argument("--metadata", type=Path, default=PRIVATE/"metadata")
    prepare.set_defaults(run=update)
    publish = sub.add_parser("deploy")
    publish.add_argument("--rollback", metavar="VERSION")
    publish.add_argument("--dry-run", action="store_true")
    publish.add_argument("--local", type=Path)
    publish.set_defaults(run=deploy)
    options = cli.parse_args()
    try:
        options.run(options)
    except (ValueError, KeyError, OSError, subprocess.CalledProcessError) as error:
        cli.error(str(error))
