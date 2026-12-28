"""Standalone receiver, also sent over SSH. Never expose the source pack."""
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import sys
import tempfile


def verify(root, version):
    if not re.fullmatch("[a-f0-9]{24}", version):
        raise ValueError("Invalid version")
    release = "releases/" + version + ".json"
    raw = (root/release).read_bytes()
    data = json.loads(raw)
    claimed = data.pop("version")
    body = json.dumps(data, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()
    if claimed != version or sha256(body).hexdigest()[:24] != version or data["schema"] != 1:
        raise ValueError("Manifest mismatch")
    files = set()

    def asset(name, extension, size=None):
        if not re.fullmatch("[a-f0-9]{24}", name.split(".")[0]) or name != name[:24]+"."+extension:
            raise ValueError("Invalid asset path")
        path = root / "objects" / name
        content = path.read_bytes()
        if path.is_symlink() or not content or sha256(content).hexdigest()[:24] != name[:24]:
            raise ValueError("Invalid object " + name)
        if size is not None and len(content) != size:
            raise ValueError("Incorrect size " + name)
        files.add("objects/"+name)
        return content

    if not data["clips"]:
        raise ValueError("Empty catalog")
    for clip in data["clips"].values():
        asset(clip["video"], "mp4", clip["videoBytes"])
        asset(clip["still"], "webp", clip["stillBytes"])
    for lang in ("en", "it"):
        text = json.loads(asset(data["guidance"][lang], "json"))
        for key in ("instructions", "mistakes"):
            if text[key].keys() != data["clips"].keys():
                raise ValueError("Incomplete guidance")
            for lines in text[key].values():
                if not isinstance(lines, list) or not lines or not all(isinstance(s, str) and s.strip() for s in lines):
                    raise ValueError("Invalid guidance")
    return raw, sorted(files)+[release]


def activate(root, version):
    raw, files = verify(root, version)
    for name in files:
        (root/name).chmod(0o644)
    (root/"objects").chmod(0o755)
    current = root/"current.json"
    previous = json.loads(current.read_bytes())["version"] if current.exists() else "none"
    with tempfile.NamedTemporaryFile(dir=root, delete=False) as tmp:
        tmp.write(raw)
    os.chmod(tmp.name, 0o644)
    os.replace(tmp.name, current)
    print(f"Active {version} · previous {previous}")


if __name__ == "__main__":
    directory = Path(sys.argv[1])
    if sys.argv[3:] == ["--list"]:
        print("\n".join(verify(directory, sys.argv[2])[1]))
    else:
        activate(directory, sys.argv[2])
