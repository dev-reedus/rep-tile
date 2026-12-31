"""Offline checks. No Docker daemon, systemd or delivery endpoints required."""
import contextlib
import io
import itertools
import json
import os
import subprocess
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import alerts

CONFIG = """ALERTS_ENABLED=true
ALERTS_TELEGRAM_ENABLED=true
TELEGRAM_BOT_TOKEN=123:private
TELEGRAM_CHAT_ID=-55
ALERTS_WEBHOOK_ENABLED=true
WEBHOOK_URL=https://example.test/events?token=private
WEBHOOK_TOKEN=secret
"""


class Alerts(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        root = Path(directory.name)
        self.path = root / ".env"
        self.path.write_text(CONFIG)
        self.cfg = alerts.config(self.path)
        self.state = {}

    def tick(self, level):
        return alerts.update(self.state, {"api": level}, self.cfg, "time", lambda: None)

    def test_timer_installer_uses_user_units(self):
        root = self.path.parent
        ctl = root / "systemctl"
        ctl.write_text('#!/bin/sh\necho "$@" >> "$HOME/calls"\n')
        ctl.chmod(0o700)
        for name in ("run.sh", "install.sh", "alerts.py"):
            (root / name).write_bytes((alerts.ROOT / name).read_bytes())
            (root / name).chmod(0o700)
        subprocess.run([root / "install.sh"], check=True, env={
            "PATH": str(root) + ":" + os.environ["PATH"], "HOME": str(root),
            "XDG_STATE_HOME": str(root / "state")})
        units = root / ".config/systemd/user"
        self.assertIn("OnUnitActiveSec=5min", (units / "reptile-alerts.timer").read_text())
        self.assertIn(str(root / "run.sh"), (units / "reptile-alerts.service").read_text())
        self.assertIn("--user enable --now reptile-alerts.timer", (root / "calls").read_text())

    @patch("alerts.send", return_value=True)
    @patch("alerts.readings")
    def test_all_switch_combinations(self, readings, send):
        for master, telegram, webhook in itertools.product((False, True), repeat=3):
            with self.subTest(flags=(master, telegram, webhook)):
                settings = CONFIG.splitlines()
                for index, value in ((0, master), (1, telegram), (4, webhook)):
                    settings[index] = settings[index].split("=")[0] + "=" + str(value).lower()
                self.path.write_text("\n".join(settings))
                send.reset_mock()
                with patch.object(alerts, "ROOT", self.path.parent), patch("sys.argv", ["run", "--test"]):
                    self.assertEqual(alerts.main(), 0)
                expected = [p for p, flag in zip(alerts.PROVIDERS, (telegram, webhook)) if master and flag]
                self.assertEqual([call.args[0] for call in send.call_args_list], expected)
        readings.assert_not_called()

    def test_disabled_credentials_optional_https_required(self):
        self.path.write_text("ALERTS_ENABLED=true\n")
        self.assertEqual(alerts.config(self.path)["channels"], [])
        for url in ("http://example.test", "https://user:pass@bad.test", ""):
            self.path.write_text(CONFIG.replace("https://example.test/events?token=private", url))
            with self.assertRaises(ValueError):
                alerts.config(self.path)

    @patch("alerts.send")
    def test_independent_retries_and_recoveries(self, send):
        send.side_effect = [True, OSError("private"), True, False, True, True]
        with contextlib.redirect_stderr(io.StringIO()) as errors:
            self.tick("critical")
            self.tick("critical")
            send.assert_not_called()
            self.assertFalse(self.tick("critical"))
            self.assertTrue(self.tick("critical"))
            self.tick("critical")
            self.tick("ok")
            self.assertFalse(self.tick("ok"))
            self.assertTrue(self.tick("ok"))
        self.assertNotIn("private", errors.getvalue())
        self.assertFalse(self.state)
        self.assertEqual([(c.args[0], c.args[2]["status"]) for c in send.call_args_list], [
            ("telegram", "critical"), ("webhook", "critical"), ("webhook", "critical"),
            ("telegram", "recovered"), ("webhook", "recovered"), ("telegram", "recovered")])

    @patch("alerts.send", return_value=True)
    def test_disk_escalation_and_unknown_samples(self, send):
        for level in ("warning", "critical", "warning", None, "ok", "ok"):
            alerts.update(self.state, {"disk": level} if level else {}, self.cfg, "now", lambda: None)
        self.assertEqual([c.args[2]["status"] for c in send.call_args_list],
                         ["warning"] * 2 + ["critical"] * 2 + ["recovered"] * 2)

    @patch("alerts.send", side_effect=[True, False, True])
    def test_recovery_only_for_successfully_notified_channels(self, send):
        self.cfg["failure_threshold"] = 1
        self.cfg["recovery_threshold"] = 1
        self.tick("critical")
        self.tick("ok")
        self.assertEqual([call.args[0] for call in send.call_args_list],
                         ["telegram", "webhook", "telegram"])
        self.assertFalse(self.state)

    @patch("alerts.send")
    @patch("alerts.readings", return_value={"sync": "warning"})
    def test_local_only_persistence_and_dry_run(self, readings, send):
        self.cfg["channels"] = []
        root = self.path.parent
        with patch.object(alerts, "STATE", root):
            alerts.check(self.cfg, "first")
            path = root / "incidents.json"
            self.assertNotIn("private", path.read_text())
            self.assertEqual(json.loads(path.read_text())["sync"]["start"], "first")
            with patch("alerts.os.replace") as replace:
                alerts.check(self.cfg, "later")
                with patch.object(alerts, "ROOT", root), patch("sys.argv", ["run", "--dry-run"]):
                    alerts.main()
                replace.assert_not_called()
        send.assert_not_called()

    @patch("alerts.http.client.HTTPSConnection")
    def test_https_payloads_and_no_redirects(self, client):
        conn = client.return_value
        response = conn.getresponse.return_value
        response.status = 204
        event = {"message": "Test", "status": "test", "started_at": "now"}
        self.assertTrue(alerts.send("webhook", self.cfg["values"], event))
        method, path, body, headers = conn.request.call_args.args
        self.assertEqual((method, path), ("POST", "/events?token=private"))
        self.assertEqual(json.loads(body), event)
        self.assertEqual(headers["Authorization"], "Bearer secret")
        response.status = 302
        self.assertFalse(alerts.send("webhook", self.cfg["values"], event))
        response.status = 200
        response.read.return_value = b'{"ok":false}'
        self.assertFalse(alerts.send("telegram", self.cfg["values"], event))
        self.assertEqual(conn.request.call_args.args[1], "/bot123:private/sendMessage")
        self.assertEqual(json.loads(conn.request.call_args.args[2])["chat_id"], "-55")
        self.assertEqual(conn.request.call_count, 3)

    @patch("alerts.probe")
    def test_outages_and_independent_backup_results(self, probe):
        probe.return_value = ""
        self.assertEqual(alerts.readings(self.cfg), {"docker": "critical"})
        probe.side_effect = ["docker", "db 0", "disabled"]
        result = alerts.readings(self.cfg)
        self.assertNotIn("api", result)
        self.assertEqual(result["postgres"], "critical")
        self.assertEqual(result["restore"], "disabled")
        probe.side_effect = ["docker", 'db 1\ndisk 2\n{"ready":true,"syncFailures":5,"cleanupFailures":2}',
                             "snapshot healthy\nbackup failed\ndrill pending"]
        result = alerts.readings(self.cfg)
        self.assertEqual(result["disk"], "critical")
        self.assertEqual(result["sync"], "warning")
        self.assertEqual(result["cleanup"], "warning")
        self.assertEqual(result["snapshot"], "ok")
        self.assertEqual(result["prune"], "warning")
        self.assertNotIn("restore", result)


if __name__ == "__main__":
    unittest.main()
