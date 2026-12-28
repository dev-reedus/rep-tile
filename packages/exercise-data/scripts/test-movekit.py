"""Private-data-free regression tests. Run with python3 packages/exercise-data/scripts/test-movekit.py."""
from hashlib import sha256
import json
from pathlib import Path
import runpy
import tempfile
import unittest
from zipfile import ZipFile

helpers = runpy.run_path(str(Path(__file__).with_name("movekit-release.py")))
activate = runpy.run_path(str(Path(__file__).with_name("activate-movekit.py")))["activate"]
encoded = helpers["encoded"]


class ReleaseTest(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        (self.root/"objects").mkdir()
        (self.root/"releases").mkdir()

    def asset(self, raw, ext):
        name = sha256(raw).hexdigest()[:24] + ext
        (self.root/"objects"/name).write_bytes(raw)
        return name

    def prepare(self, video):
        guide = self.asset(encoded({k: {"example": ["cue"]} for k in ("instructions", "mistakes")}), ".json")
        clip = dict(video=self.asset(video, ".mp4"), still=self.asset(b"still", ".webp"),
                    videoBytes=len(video), stillBytes=5)
        body = dict(schema=1, clips={"example": clip}, guidance=dict(en=guide, it=guide))
        version = sha256(encoded(body)).hexdigest()[:24]
        (self.root/"releases"/(version+".json")).write_bytes(encoded(dict(version=version, **body)))
        return version, self.root/"objects"/clip["video"]

    def test_verify_before_switch_and_rollback(self):
        first, _ = self.prepare(b"v1")
        second, file = self.prepare(b"v2")
        active = self.root/"current.json"
        activate(self.root, first)
        file.write_bytes(b"bad")
        with self.assertRaises(ValueError):
            activate(self.root, second)
        self.assertEqual(json.loads(active.read_bytes())["version"], first)
        file.write_bytes(b"v2")
        activate(self.root, second)
        self.assertEqual(json.loads(active.read_bytes())["version"], second)
        activate(self.root, first)
        self.assertEqual(json.loads(active.read_bytes())["version"], first)

    def test_report_missing_translation_and_fields(self):
        archive = self.root/"pack.zip"
        with ZipFile(archive, "w") as z:
            z.writestr("added.mp4", b"v1")
        (self.root/"metadata.json").write_bytes(encoded([dict(slug="added", name="New")]))
        (self.root/"i18n").mkdir()
        (self.root/"i18n/it.json").write_bytes(encoded({"exercises": []}))
        names, _, errors = helpers["inspect_pack"](archive, self.root, {})
        self.assertEqual(names, {"added"})
        self.assertEqual(len(errors), 3)
        self.assertEqual(helpers["differences"]({"a": {"name": 1}}, {"a": {"name": 2}}), {"a": ["name"]})


if __name__ == "__main__":
    unittest.main()
