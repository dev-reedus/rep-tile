"""Private, one-shot RepTile alert checker. No credentials in child environments."""
import argparse
import datetime as dt
import fcntl
import http.client
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
ADMIN = str(ROOT.parent / "admin.sh")
STATE = Path(os.environ.get("XDG_STATE_HOME") or Path.home() / ".local/state") / "reptile-alerts"
PROVIDERS = ("telegram", "webhook")
LABELS = {
    "docker": "Docker unavailable",
    "postgres": "PostgreSQL unavailable",
    "api": "API unavailable",
    "disk": "Low disk space",
    "sync": "Repeated sync failures",
    "cleanup": "Repeated cleanup failures",
    "scheduler": "Backup scheduler unavailable",
    "snapshot": "Nightly backup missed",
    "prune": "Backup pruning overdue",
    "restore": "Monthly restore drill overdue",
    "test": "Test notification",
}


def config(path):
    values = {}
    if path.exists():
        for line in path.read_text().splitlines():
            if not line.strip() or line.lstrip().startswith("#"):
                continue
            key, sep, value = line.partition("=")
            if not sep or key in values or not re.fullmatch("[A-Z_]+", key):
                raise ValueError("Invalid or duplicate setting")
            values[key] = value.strip()

    def flag(key):
        value = values.get(key, "false")
        if value not in ("true", "false"):
            raise ValueError(key)
        return value == "true"

    if not flag("ALERTS_ENABLED"):
        return None
    channels = [p for p in PROVIDERS if flag(f"ALERTS_{p.upper()}_ENABLED")]
    if "telegram" in channels:
        if not re.fullmatch(r"[0-9]+:[A-Za-z0-9_-]+", values.get("TELEGRAM_BOT_TOKEN", "")):
            raise ValueError("TELEGRAM_BOT_TOKEN")
        if not re.fullmatch(r"-?\d+|@[A-Za-z0-9_]+", values.get("TELEGRAM_CHAT_ID", "")):
            raise ValueError("TELEGRAM_CHAT_ID")
    if "webhook" in channels:
        url = urlsplit(values.get("WEBHOOK_URL", ""))
        if url.scheme != "https" or not url.hostname or url.username is not None or url.fragment:
            raise ValueError("WEBHOOK_URL")
        if url.port == 0:
            raise ValueError("WEBHOOK_URL")
    result = {"channels": channels, "values": values}
    for key, default in (("disk_warning_percent", 15), ("disk_critical_percent", 5),
                         ("failure_threshold", 3), ("recovery_threshold", 2), ("sync_failures", 5)):
        result[key] = int(values.get("ALERTS_" + key.upper(), default))
        if result[key] <= 0:
            raise ValueError(key)
    if not result["disk_critical_percent"] < result["disk_warning_percent"] <= 100:
        raise ValueError("Disk thresholds")
    return result


def probe(*args):
    try:
        process = subprocess.run(args, capture_output=True, timeout=35, text=True)
        return process.stdout if process.returncode == 0 else ""
    except (OSError, subprocess.TimeoutExpired):
        return ""


def readings(cfg):
    # Missing readings freeze an incident, never manufacture a recovery.
    usage = shutil.disk_usage(ROOT)
    free = 100 * usage.free / usage.total
    result = {}
    if not probe("docker", "info", "--format", "{{.ServerVersion}}").strip():
        return {"docker": "critical"}
    result["docker"] = "ok"
    lines = probe(ADMIN, "alert-probe").splitlines()
    db = "db 1" in lines
    result["postgres"] = "ok" if db else "critical"
    volume = next((float(s[5:]) for s in lines if s.startswith("disk ")), None)
    if volume is not None:
        free = min(free, volume)
    if free < cfg["disk_critical_percent"]:
        result["disk"] = "critical"
    elif free < cfg["disk_warning_percent"]:
        result["disk"] = "warning"
    elif volume is not None:
        result["disk"] = "ok"

    if db:
        data = next((json.loads(s) for s in lines if s.startswith("{")), {})
        result["api"] = "ok" if data.get("ready") is True else "critical"
        if result["api"] == "ok":
            result["sync"] = "warning" if data["syncFailures"] >= cfg["sync_failures"] else "ok"
            result["cleanup"] = "warning" if data["cleanupFailures"] >= 2 else "ok"

    backup = probe(ADMIN, "backup-status", "--alerts").strip()
    if backup == "disabled":
        result.update(dict.fromkeys(("scheduler", "snapshot", "prune", "restore"), "disabled"))
    else:
        results = dict(re.findall(r"^(snapshot|backup|drill) (healthy|pending|stale|missing|failed)$",
                                  backup, re.MULTILINE))
        result["scheduler"] = "ok" if len(results) == 3 else "critical"
        for step, key in (("snapshot", "snapshot"), ("backup", "prune"), ("drill", "restore")):
            status = results.get(step)
            # A missed upload also prevents pruning. Keep existing failures
            # open, without opening a second incident for a skipped step.
            if key == "prune" and results.get("snapshot") != "healthy" and status != "failed":
                continue
            if status == "healthy":
                result[key] = "ok"
            elif status in ("stale", "missing", "failed"):
                result[key] = "warning" if key == "prune" else "critical"
    return result


def send(channel, values, event):
    headers = {"Content-Type": "application/json"}
    if channel == "telegram":
        url = urlsplit("https://api.telegram.org/bot" + values["TELEGRAM_BOT_TOKEN"] + "/sendMessage")
        text = f"RepTile · {event['status'].upper()}\n{event['message']}\nStarted {event['started_at']}"
        if event["status"] == "recovered":
            text += f"\nRecovered {event['observed_at']}"
        body = {"chat_id": values["TELEGRAM_CHAT_ID"], "text": text}
    else:
        url = urlsplit(values["WEBHOOK_URL"])
        if values.get("WEBHOOK_TOKEN"):
            headers["Authorization"] = "Bearer " + values["WEBHOOK_TOKEN"]
        body = event
    # Do not follow redirects, log credentials or echo provider responses.
    connection = http.client.HTTPSConnection(url.hostname, url.port, timeout=8)
    try:
        target = url.path or "/"
        if url.query:
            target += "?" + url.query
        connection.request("POST", target, json.dumps(body).encode(), headers)
        response = connection.getresponse()
        if not 200 <= response.status < 300:
            return False
        return channel != "telegram" or json.loads(response.read(65536)).get("ok") is True
    finally:
        connection.close()


def deliver(channel, cfg, key, status, started, now):
    event = {"version": 1, "service": "RepTile", "incident": key, "status": status,
             "message": LABELS[key], "started_at": started, "observed_at": now}
    try:
        if send(channel, cfg["values"], event):
            return True
    except (OSError, ValueError, http.client.HTTPException, AttributeError):
        pass
    print(f"{channel} delivery failed for {key}", file=sys.stderr)
    return False


def update(state, observations, cfg, now, save):
    """Persist each acknowledgement so one failed channel cannot replay another."""
    success = True
    for key, level in observations.items():
        incident = state.get(key)
        if level == "disabled":
            state.pop(key, None)
            continue
        if level == "ok":
            if not incident:
                continue
            if not incident.get("active"):
                state.pop(key)
                continue
            incident["good"] = min(incident["good"] + 1, cfg["recovery_threshold"])
            if incident["good"] < cfg["recovery_threshold"]:
                continue
            status = "recovered"
        else:
            if incident is None:
                incident = state[key] = {"start": now, "bad": 0, "good": 0, "sent": {}}
            incident["good"] = 0
            limit = cfg["failure_threshold"] if key in ("docker", "postgres", "api", "scheduler") else 1
            incident["bad"] = min(limit, incident["bad"] + 1)
            if incident["bad"] < limit:
                continue
            if incident.get("active") != "critical":
                incident["active"] = level
            status = incident["active"]

        sent = incident["sent"]
        for channel in cfg["channels"]:
            if status == "recovered" and channel not in sent:
                continue
            if sent.get(channel) == status:
                continue
            if deliver(channel, cfg, key, status, incident["start"], now):
                if status == "recovered":
                    del sent[channel]
                else:
                    sent[channel] = status
                save()
            else:
                success = False
        if status == "recovered" and not any(p in sent for p in cfg["channels"]):
            state.pop(key)
    save()
    return success


def check(cfg, now):
    STATE.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (STATE / "lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        path = STATE / "incidents.json"
        previous = path.read_text() if path.exists() else "{}"
        state = json.loads(previous)

        def save():
            nonlocal previous
            data = json.dumps(state, sort_keys=True)
            if data != previous:
                with tempfile.NamedTemporaryFile(mode="w", dir=STATE, delete=False) as tmp:
                    tmp.write(data)
                os.replace(tmp.name, path)
                previous = data

        return update(state, readings(cfg), cfg, now, save)


def main():
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    for name in ("status", "dry-run", "test"):
        mode.add_argument("--" + name, action="store_true")
    args = parser.parse_args()
    cfg = config(ROOT / ".env")
    if not cfg:
        if args.status or args.dry_run or args.test:
            print("Alerts disabled")
        return 0
    now = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
    if args.status or args.dry_run or args.test:
        print("Enabled channels:", ", ".join(cfg["channels"]) or "none (local only)")
    if args.status:
        path = STATE / "incidents.json"
        state = json.loads(path.read_text()) if path.exists() else {}
        for key, incident in state.items():
            print(key, incident.get("active", "pending"), incident["start"],
                  "notified:", ", ".join(incident["sent"]) or "none")
        if not state:
            print("No recorded incidents")
        return 0
    if args.dry_run:
        for key, value in readings(cfg).items():
            print(key, value)
        return 0
    if args.test:
        results = [deliver(p, cfg, "test", "test", now, now) for p in cfg["channels"]]
        return 0 if all(results) else 1
    return 0 if check(cfg, now) else 1


if __name__ == "__main__":
    os.umask(0o077)
    try:
        sys.exit(main())
    except BlockingIOError:
        sys.exit("Another alert check is running.")
    except (ValueError, KeyError, TypeError, OSError):
        sys.exit("Cannot run alerts. Check infra/alerts/.env and the private state directory.")
