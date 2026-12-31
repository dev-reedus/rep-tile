# Self-hosting with Docker

[RepTile](../README.md) · [API configuration](../apps/server/README.md) · [Logging](LOGGING.md) · [Backups](backup/README.md)

Run RepTile on a server with Docker and a current Compose plugin. The default installation serves the web app on port 8092. Diaries stay on each device. You can add accounts and sync later.

[Updates](#configuration-and-updates) · [Prebuilt images](#prebuilt-docker-images) · [Accounts and sync](#optional-accounts-and-sync) · [Reverse proxy](#reverse-proxy-targets) · [SSH administration](#account-administration-over-ssh)

## Start the web app

```sh
git clone https://github.com/dev-reedus/rep-tile.git
cd rep-tile
docker compose -f infra/docker-compose.yml up -d --build --wait
```

Open `http://localhost:8092` on the host. For access from other devices, serve the app over HTTPS for offline use and installation. Browser storage belongs to the site's origin. Before changing the scheme, hostname or port, export a diary backup and import it at the new address.

Run commands from the repository root unless a section specifies another directory.

> Self-hosted builds pair the MoveKit exercise list with Gym visual animations. Some exercises share a clip or show a similar variation. If you own a MoveKit license, you can [import your own copy](../packages/exercise-data/README.md#optional-movekit-import).

The web build serves the [privacy policy](../PRIVACY.md) at `/privacy` and account deletion instructions at `/delete-account`. Italian versions use `/it/privacy` and `/it/delete-account`. These pages work without JavaScript. If you use your own web server, serve the corresponding `.html` files before falling back to the app. For browser account deletion, enable the same account server used by your mobile clients.

## Configuration and updates

Copy [infra/.env.example](.env.example) to `infra/.env` if you need custom settings. Preserve any existing file. Set `REPTILE_PORT` to change the published web port. To limit it to the host, use a loopback binding such as `127.0.0.1:8092`.

With Bash, the launcher selects the Compose files from your settings and waits for health checks.

```sh
infra/run.sh             # build the current checkout
infra/run.sh --pull      # fast-forward before building
infra/run.sh 3000        # remember a different web port
```

Existing Raspberry Pi installations can keep using `infra/web/run-on-pi.sh`. It defaults to `--pull` and accepts `--no-pull`. For web-only deployment over SSH, `infra/web/deploy.sh user@host` builds locally for the remote Docker platform and transfers the image. Use a separate deployment directory for this workflow.

## Prebuilt Docker images

Leave `REPTILE_IMAGE_TAG` empty to keep building from source. Once a release is published, use its matching `infra/` folder and set the exact tag in `infra/.env`. For example, for a release named `v1.2.3` you would set

```dotenv
REPTILE_IMAGE_TAG=v1.2.3
```

Run `infra/run.sh`. The launcher pulls missing images for Linux AMD64 or ARM64 and skips compilation. It selects only the services you enabled, so a backend-only installation needs no web image. Keep the same deployment directory, Compose project name and database credentials when switching. The launcher builds the optional backup image locally when configured, even with prebuilt web and API images.

The default packages are `ghcr.io/dev-reedus/rep-tile/web` and `ghcr.io/dev-reedus/rep-tile/server`. Set `REPTILE_IMAGE_PREFIX` to a fork or mirror's registry path without the service name or trailing slash. To upgrade, back up your data, update the deployment files and change the pinned tag. The launcher's `--pull` option updates the Git checkout only.

### Publishing a release

Pushing a Git tag in the form `vMAJOR.MINOR.PATCH` triggers the release jobs in [Checks](../.github/workflows/checks.yml). After the normal checks pass, native Linux runners build and smoke-test both images and push architecture-specific tags to GHCR under the repository path. The final job combines them under the version tag. Use a fresh version for each release. After the first publish, check package visibility and enable public access for both packages if anonymous pulls are intended.

## Optional accounts and sync

The API uses PostgreSQL and [Resend or SMTP](../apps/server/README.md#email-delivery). The examples below use Resend. Use a verified sender. For a new installation, run `openssl rand -hex 32` twice to generate distinct database and runtime passwords. Keep both values with the database volume and restrict access to `infra/.env`.

### Backend only

To run Fastify and PostgreSQL for native clients, set these values in `infra/.env` and run `infra/run.sh` from the checkout root.

```dotenv
REPTILE_WEB_ENABLED=false
REPTILE_API_ENABLED=true
REPTILE_DB_PASSWORD=
REPTILE_RUNTIME_PASSWORD=
RESEND_API_KEY=
MAIL_FROM=
```

This builds the server without a web image or exercise media. Neither hostname setting is required. Serve the API over HTTPS through your reverse proxy. The launcher stops an existing web service in this Compose project after the backend passes its health checks.

In this mode, the API uses `WEB_ORIGIN=native-only` and rejects browser cookie authentication. In the installed Android or iOS app, [choose your server](../apps/client/README.md#choose-a-server-on-android-or-ios) using its public HTTPS address.

### Web and backend together

Use two HTTPS hostnames on the same site. Set these values in `infra/.env`.

```dotenv
REPTILE_WEB_ENABLED=true
REPTILE_API_ENABLED=true
REPTILE_WEB_HOST=app.example.com
REPTILE_API_HOST=api.example.com
REPTILE_DB_PASSWORD=
REPTILE_RUNTIME_PASSWORD=
RESEND_API_KEY=
MAIL_FROM=
```

Run `infra/run.sh` after changing settings. The web container adds the public API origin at startup. Accept any pending app update in installed browsers to refresh the offline copy. Configure TLS and routing in your own reverse proxy, and disable caching for the API.

### Reverse proxy targets

Use the API column alone for backend-only deployments.

| Proxy location             | Web target         | API target         |
| -------------------------- | ------------------ | ------------------ |
| On the host                | `127.0.0.1:8092`   | `127.0.0.1:3001`   |
| On a shared Docker network | `reptile-web:8080` | `reptile-api:3001` |

By default, the API binds to loopback on `REPTILE_API_PORT` (3001). Set `REPTILE_PROXY_NETWORK` to an existing Docker network name to enable the container aliases and remove the API host port. When enabled, the web client keeps its published port in either mode. PostgreSQL uses an internal network and a persistent volume.

Check `/health` on the API host and `/healthz` on the web host if enabled. Verify email delivery and [configure backups](backup/README.md) before rollout.

Review [client addresses and rate limits](../apps/server/README.md#client-addresses-and-rate-limits) before enabling forwarded headers. For sign-in options, see [registration policy](../apps/server/README.md#registration-policy) and [passkeys](../apps/server/README.md#passkeys).

## Database permissions

**Upgrading from 0.13.0** — Keep `REPTILE_DB_PASSWORD` unchanged. Generate a separate `REPTILE_RUNTIME_PASSWORD` with `openssl rand -hex 32` and add it to `infra/.env` before starting the matching API image. Web-only installations need no changes.

The migration job creates the restricted login automatically and checks it on subsequent deployments. See the [PostgreSQL role guide](DATABASE.md) for verification, rotation and rollback.

## Database backups

For an API deployment, configure [encrypted PostgreSQL backups and monthly restore tests](backup/README.md). Remote backups are disabled by default. To enable them, configure `infra/backup/.env` on the API host manually or with `./infra/backup/setup-r2.sh`, save the encryption password off-host and run `./infra/run.sh`. The launcher builds the backup image, initializes a new repository or verifies the existing one, then starts the nightly backup and isolated restore services alongside the API. Use `./infra/run.sh --stop` to stop the stack, including backups.

## Managing the stack directly

From `infra/`, select the Compose files explicitly when working without the launcher. The launcher reads `REPTILE_WEB_ENABLED`, `REPTILE_API_ENABLED` and `REPTILE_PROXY_NETWORK` to choose these files.

```sh
# Backend only
docker compose -f compose.api.yml up -d --build --wait

# Web, API and database
docker compose -f compose.api.yml -f compose.web.yml up -d --build --wait

# Same stack with a shared Docker network
docker compose -f compose.api.yml -f compose.web.yml -f compose.network.yml up -d --build --wait
```

For a backend-only deployment with a shared network, add `-f compose.network.yml` to the backend-only command. For a stack with backups, append `-f backup/compose.yml` to include the scheduler and restore helper. Use the same files with `ps`, `logs` or `down`. To switch back to web only, stop the full stack with `down`, keep the database volume by omitting `-v`, set `REPTILE_WEB_ENABLED=true` and `REPTILE_API_ENABLED=false`, and run `infra/run.sh`.

## Account administration over SSH

Run these commands from the checkout root on the API host, using the same Docker context and Compose project as the deployment. The CLI uses the API container for process metrics and the PostgreSQL container for database queries. It exposes no HTTP routes and needs Docker access. For the separate development stack in `infra/server`, put `--standalone` before the command.

| Command                          | Result                                                                                          |
| -------------------------------- | ----------------------------------------------------------------------------------------------- |
| `./infra/admin.sh alerts`        | [Operational alerts](alerts/README.md), enabled channels and recorded incidents                 |
| `./infra/admin.sh backup-status` | [Scheduled backup health](backup/README.md#backup-health), pruning and isolated restore results |
| `./infra/admin.sh db-status`     | [Database health](DATABASE.md#database-health), disk space, lock waits, migrations and cleanup  |
| `./infra/admin.sh status`        | API version, uptime, readiness, database pool, cleanup, response totals and latency             |
| `./infra/admin.sh grants`        | Inspect database roles and effective table privileges                                           |
| `./infra/admin.sh stats`         | Account, verification, session and sync totals                                                  |
| `./infra/admin.sh users`         | Newest accounts first, 50 per page. Use `users 2` for the next page.                            |
| `./infra/admin.sh user`          | Prompt for an email and show account metadata, session count and last sync write                |
| `./infra/admin.sh delete-user`   | Prompt for an email, show the matching account and require explicit confirmation                |

Run `./infra/admin.sh status` over SSH after deploying a compatible API image. It samples busy and waiting database connections before running the same read-only schema check as `/health`. A failed check still prints the available metrics and returns a nonzero exit code. If the API container is stopped or the private socket is unavailable, the command fails without a report. Last cleanup shows the outcome and UTC completion time of the most recent startup or hourly cleanup.

The API keeps fixed counters in memory from process start. Restarting resets them. Completed HTTP responses except `/health` contribute to the total and latency percentages, including errors and rate-limited responses. The summary retains no request content or client identifiers and writes no periodic snapshots. The Docker image enables a Linux abstract Unix socket inside the API network namespace. Keep that namespace private to the API container.

Both single-account commands accept an address as the last argument. Omit it to keep the address out of shell history. Keep terminal output private. Session counts include unexpired sessions on devices that may be offline. Sync row counts include retained deletion records.

For requests sent to `privacy@reedus.dev`, first verify that the account belongs to the requester and is on your server. Send a fresh confirmation request to the registered address and wait for an explicit reply. Never ask for a password, verification code or diary file. Explain that deletion is permanent and offer the user time to export their data.

Run `./infra/admin.sh delete-user`, check the account and deployment, then type the exact confirmation shown. Any other answer cancels. The database checks the original account ID and email again before deleting the account, sessions, reset codes, synced diary and sync receipts in one operation. Local diaries and exported files stay on users’ devices. Encrypted [backups](backup/README.md) expire separately. Confirm completion with the requester only after the command reports success.
