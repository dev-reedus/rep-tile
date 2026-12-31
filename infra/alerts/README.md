# Operational alerts

The optional checker runs every five minutes on the self-hosted API host. It uses Python 3.9+ with the standard library, the Docker CLI and the deployment user's systemd timer. Deploy matching API and backup images through [the launcher](../README.md) first.

## Choose delivery channels

From the checkout root, create a private configuration once.

```sh
(umask 077 && cp -n infra/alerts/.env.example infra/alerts/.env)
chmod 600 infra/alerts/.env
```

Edit `infra/alerts/.env` with unquoted values. Every switch defaults to `false`. Changes apply on the next run. Credentials are only required for enabled channels.

| ALERTS_ENABLED | ALERTS_TELEGRAM_ENABLED | ALERTS_WEBHOOK_ENABLED | Behavior                                                                |
| -------------- | ----------------------- | ---------------------- | ----------------------------------------------------------------------- |
| false          | either                  | either                 | Skip probes and all delivery, including tests. Preserve incident state. |
| true           | false                   | false                  | Track incidents locally                                                 |
| true           | true                    | false                  | Telegram                                                                |
| true           | false                   | true                   | HTTPS webhook                                                           |
| true           | true                    | true                   | Both, with independent retries                                          |

For Telegram set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` for a destination the bot can message. The checker uses [sendMessage](https://core.telegram.org/bots/api#sendmessage).

For a webhook set `WEBHOOK_URL` to an HTTPS endpoint. Optionally supply `WEBHOOK_TOKEN` for an Authorization bearer header. The receiver should return HTTP 2xx without redirecting. The JSON POST contains only fixed incident labels, status and UTC timestamps. A receiver can deduplicate retries using service, incident, started_at and status.

```json
{
  "version": 1,
  "service": "RepTile",
  "incident": "postgres",
  "status": "critical",
  "message": "PostgreSQL unavailable",
  "started_at": "2026-12-31T14:30:00+00:00",
  "observed_at": "2026-12-31T14:40:00+00:00"
}
```

Use `status` to distinguish `warning`, `critical`, `recovered` and `test`. The same incident label appears on recovery. Delivery timeouts can cause duplicate requests if the receiver accepted a message before the timeout.

## Check and install

Use the same Linux account and Compose project as the deployment. Ensure that account has Docker access and the deployment settings are in `infra/.env`. The user service runs independently of your interactive shell.

```sh
./infra/alerts/run.sh --dry-run  # Read current conditions without sending or recording
./infra/admin.sh alerts          # Show enabled channels and recorded incidents
./infra/alerts/run.sh --test     # Send a test to each enabled destination
./infra/alerts/install.sh        # Install and enable the current user's timer
systemctl --user status reptile-alerts.timer
journalctl --user -u reptile-alerts.service -n 20
```

For unattended operation verify that the user manager runs after logout and reboot. Check `loginctl show-user "$USER" -p Linger`. If needed, enable it with `loginctl enable-linger "$USER"` on the host. Rerun the installer if you move the checkout. Stop the timer with `systemctl --user disable --now reptile-alerts.timer` before planned downtime. To pause checks and delivery while keeping the timer installed set `ALERTS_ENABLED=false`.

## Conditions and recovery

Start in local-only mode and tune the [defaults](.env.example) against normal disk use and traffic on the target host.

- Docker, PostgreSQL, API and backup scheduler availability require three consecutive failed checks. A Docker outage suppresses container checks. A database outage suppresses API and sync checks.
- The lower free percentage across the checkout and PostgreSQL filesystems triggers a warning below 15% and a critical escalation below 5%.
- Five sync push or pull 5xx responses in the current and previous 14 one-minute buckets trigger a warning. Two consecutive failed cleanups also trigger a warning. These counters reset at API restart.
- A missed [scheduled snapshot](../backup/README.md#backup-health) or prune becomes overdue at 03:15 UTC. The monthly restore deadline is 02:15 UTC on the second day of the month. Disabled backups skip these checks. A missed upload suppresses a skipped prune.
- Two healthy samples confirm recovery. Unavailable dependent readings leave existing incidents open. Delivery failures retry on the next check while the incident remains active. Only destinations that received an alert receive its recovery. The checker stores counters and acknowledgements under `$XDG_STATE_HOME/reptile-alerts` (default `~/.local/state/reptile-alerts`). It replaces the state file only when state changes.

## Monitor the host externally

A stopped Pi cannot send its own alerts. From outside the home network, check the public API's `/health` URL for HTTP 200 and the expected healthy response. Use a grace period for short outages and test tunnel failure during planned maintenance. The existing `BACKUP_HEARTBEAT_URL` is separate from the alert switches. It confirms the scheduled cycle externally and can overlap with backup alerts. Choose destinations accordingly.
