# RepTile API

[RepTile](../../README.md) · [Docker deployment](../../infra/README.md) · [Account administration](../../infra/README.md#account-administration-over-ssh) · [Client guide](../client/README.md)

The Fastify service in `apps/server` exposes `GET /health` and optional account routes. In [Docker deployments](../../infra/DATABASE.md), a dedicated job provisions the runtime login and applies migrations. The API verifies the resulting history before listening. Local Node development runs migrations in the API process. The client stores the diary locally. Account requests go to the server selected on the device or configured in the build. Sync requires a separate opt-in.

[Local development](#local-development) · [Accounts](#optional-account-api) · [Email](#email-delivery) · [Passkeys](#passkeys) · [Rate limits](#client-addresses-and-rate-limits) · [Diagnostics](#api-operational-events)

## Local development

Run commands from the repository root.

To run the development stack separately from the web app, create `infra/server/.env` once from [the example](../../infra/server/.env.example). Generate separate values for `REPTILE_DB_PASSWORD` and `REPTILE_RUNTIME_PASSWORD` by running `openssl rand -hex 32` twice. Keep existing values when reusing the database volume.

```sh
docker compose --env-file infra/server/.env -f infra/server/compose.yml up --build --wait
curl -fsS http://127.0.0.1:3001/health
docker compose --env-file infra/server/.env -f infra/server/compose.yml down
```

The API binds to loopback on the host. PostgreSQL stays on the Compose network. Stopping the stack retains the database volume. The health endpoint returns HTTP 200 when the database is ready and 503 when it is unavailable.

For a local Node process, set `DATABASE_URL` to a dedicated PostgreSQL database and run `pnpm dev:server`. The defaults are `HOST=127.0.0.1` and `PORT=3001`. Append new SQL migrations to the list in `apps/server/src/migrate.ts`. Previously applied files are checksum-verified on startup.

Set `TEST_DATABASE_URL` to a separate disposable database to run migration, account and two-device sync integration tests with `pnpm test`. Each test creates and removes its own schema and uses a fake inbox when needed. CI supplies PostgreSQL automatically.

## Configure the default server

With `pnpm dev`, **Settings → Manage account** is visible by default and uses `http://localhost:3001`. You can preview the forms while the API is offline. To hide them during development, set `VITE_API_ORIGIN=` in `apps/client/.env.local`.

Production web builds hide account controls by default. To enable them or override the development origin, enable the [account API](#optional-account-api) and put its exact origin, such as `VITE_API_ORIGIN=https://api.example.com`, in `apps/client/.env.local`. Restart Vite or rebuild the client. For Docker, set `REPTILE_API_ORIGIN=https://api.example.com` on the web container at startup. The launcher sets this automatically for combined deployments. For native builds, setting this variable before `pnpm --filter @reptile/client cap:sync` supplies an optional default server. Use a server the device can reach.

Use HTTPS on the same site for the web app and API. Set the server's `WEB_ORIGIN` to the client origin. HTTP localhost can work for Chromium development, but WebKit rejects the secure cookie there. The app checks cookie persistence at sign-in.

## Server discovery

`GET /server/info` publishes server metadata without authentication. Set `REPTILE_SERVER_NAME` in the server environment to customize the display name (default `RepTile`, up to 80 characters). This name is public. Verify the HTTPS address independently before trusting a server with credentials or a diary.

```json
{
  "service": "reptile",
  "name": "RepTile",
  "version": "0.13.0",
  "apiVersion": 1,
  "features": {
    "accounts": true,
    "registration": true,
    "invitationRequired": false,
    "passkeys": { "rp": "app.example.com", "android": false },
    "sync": true,
    "accountDeletion": true
  }
}
```

The server package supplies `version`. Compatibility depends on `apiVersion` and supported features. A server with accounts disabled reports all feature flags as false. Use `GET /health` to check database availability separately.

Upgrade the server before updating native clients. Android and iOS check for API version 1, accounts, sync and account deletion before sending credentials. Discovery sends no tokens, cookies or diary data and refuses redirects. If the check fails, the app keeps the local diary and saved session. Browser deployments continue using their configured origin.

## Registration policy

Set `REPTILE_REGISTRATION` in the API environment (`infra/.env` for the self-hosted stack or `infra/server/.env` for the standalone API). Restart the API with the updated environment. If you use the launcher, rerun `infra/run.sh`.

| Value            | Who can register                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------- |
| `open` (default) | Anyone who can verify their email address.                                                                    |
| `invite`         | Anyone with the shared invitation code who can verify their email address.                                    |
| `closed`         | No new accounts, including pending verifications. Existing users can still sign in, reset passwords and sync. |

For a private server, set `REPTILE_REGISTRATION=invite`. Generate a code with `openssl rand -hex 24` and set `REPTILE_INVITE_CODE` to that value. Use 16–128 letters, digits, underscores or hyphens. Keep it out of client builds and source control. Share it privately with people you invite. The code is reusable until you change it and restart the API. Clear it before switching to `open`.

The app checks the policy when you open **Create account**. In invite mode, enter the invitation code from the operator and the separate one-time verification code sent by email. Both `POST /auth/register` and `POST /auth/verify` require the current `inviteCode` in their JSON bodies. A policy change applies even if the email has already been sent. Closed registration returns HTTP 403 with `registration_closed`. Missing or incorrect invitations return HTTP 403 with `invitation_required`.

## Optional account API

For the standalone API, leave the origin and mail settings unset to disable accounts. To enable them, set `WEB_ORIGIN` to the exact web origin without a trailing slash and configure [email delivery](#email-delivery). The self-hosting launcher sets the web origin or native-only mode for you.

| Endpoint                                | JSON body                                        | Result                                                                                                    |
| --------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `POST /auth/register` or `/auth/forgot` | `email`, optional `language` (en or it)          | 202 for a valid request. Single-use codes expire in 10 minutes for signup or 15 minutes for reset.        |
| `POST /auth/verify`                     | `email`, `token`, `password` (15+ characters)    | 204 on signup. Six digits, five attempts per code. Wait 60 seconds to resend.                             |
| `POST /auth/reset`                      | `token`, `password` (at least 15 characters)     | 204 after changing the password and revoking sessions and passkeys.                                       |
| `POST /auth/login`                      | `email`, `password`                              | An access token valid for 10 minutes and a device session lasting up to 30 days.                          |
| `POST /auth/refresh` or `/auth/logout`  | `{}` on web, `refreshToken` on native            | Rotate the session credentials or end this session.                                                       |
| `POST /auth/passkeys/login/options`     | Empty JSON object                                | Issue a three-minute, single-use challenge for discoverable sign-in.                                      |
| `POST /auth/passkeys/login`             | `challenge`, `credential`                        | Verify user presence, user verification, domain, signature, account and counter. Issue the usual session. |
| `GET /auth/passkeys`                    | Bearer token                                     | List passkey IDs, labels and creation dates.                                                              |
| `POST /auth/passkeys/add/options`       | Bearer token and current `password`              | Issue registration options tied to this session.                                                          |
| `POST /auth/passkeys/add`               | Bearer token, `challenge`, `label`, `credential` | Register a verified credential.                                                                           |
| `POST /auth/passkeys/rename`            | Bearer token, `id`, `label`                      | Rename a passkey.                                                                                         |
| `POST /auth/passkeys/remove`            | Bearer token, `id`, current `password`           | Revoke a passkey.                                                                                         |
| `GET /auth/me`                          | Send `Authorization: Bearer <accessToken>`       | The account ID and email.                                                                                 |
| `GET /account/export`                   | Bearer token                                     | Download a format 4 JSON backup. A 409 means the server is missing referenced rows.                       |
| `POST /account/delete`                  | Bearer token and current `password`              | Delete the authenticated account and revoke all sessions.                                                 |

Web POSTs require the configured Origin. Serve the app and API over HTTPS on the same site and include credentials for the secure HttpOnly refresh cookie. Native apps send `X-Reptile-Client: native` and receive the refresh token in JSON for secure storage. Serialize refresh requests across tabs. Reusing an old refresh token revokes that device session.

Sync uses the same bearer token. `POST /sync/push` accepts up to 50 row changes per request (1 MiB body limit) with the last cursor and the device time. `GET /sync/pull?since=0` starts a paginated pull. Continue with the returned cursor while `more` is true. Both endpoints require the account service.

Email delivery is best effort. A 202 response acknowledges the request without revealing account status or guaranteeing delivery. Wait a minute before requesting another code.

## Email delivery

Choose one provider on the server in `infra/.env` (or `infra/server/.env` for the standalone API). Verification and password reset messages use the same provider. Keep all mail credentials out of client builds and source control. Restart the API with the updated environment.

The hosted RepTile service uses `MAIL_FROM=noreply@reedus.dev`. Self-hosted deployments should use a sender on their own verified domain.

**Resend** remains the default. Existing configurations with `MAIL_FROM` and `RESEND_API_KEY` continue working without changes.

**SMTP** requires a relay that accepts mail from your sender address. Replace the Resend settings with the following example and use your provider's values.

```dotenv
MAIL_PROVIDER=smtp
MAIL_FROM=accounts@example.com
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-smtp-username
SMTP_PASSWORD='your-smtp-password'
SMTP_TIMEOUT_MS=10000
```

With `SMTP_SECURE=false`, the server requires STARTTLS before sending credentials or mail. For implicit TLS set `SMTP_SECURE=true`. The default port is 587 for STARTTLS and 465 for implicit TLS. The timeout applies to connection, greeting and socket inactivity. Set it between 1000 and 120000 milliseconds. Leave both credentials unset for a trusted relay that accepts unauthenticated mail.

For local testing with an isolated Mailpit relay, use the relay's reachable hostname, port 1025, `SMTP_SECURE=false` and `SMTP_ALLOW_PLAINTEXT=true`. Omit both credentials. This sends verification codes unencrypted, so use only test accounts. In Docker, `localhost` points to the API container itself.

Test delivery by registering a test account or requesting a password reset for an existing account. Check the inbox and the API logs. Delivery failures never trigger a fallback to a different provider.

## Passkeys

For the sign-in flow, see [using passkeys](../client/README.md#passkeys).

Upgrade the API first. The server applies migration 006 at startup. Web passkeys use the exact hostname of `WEB_ORIGIN` as the relying party ID. Use a stable HTTPS domain such as `https://app.example.com`. Chromium development on `http://localhost` also works. The controls appear when both the server and client support the domain.

### Signed Android and iOS builds

Native passkeys are opt-in per build. Set `VITE_API_ORIGIN=https://api.example.com` and `VITE_PASSKEY_RP_ID=app.example.com` in `apps/client/.env.local` before running `pnpm --filter @reptile/client cap:sync`. The app uses passkeys only with that API and relying party. Other servers selected on the device use password sign-in. For a native-only API, keep `WEB_ORIGIN=native-only` and set `REPTILE_PASSKEY_ORIGIN=https://app.example.com` on the server.

Serve the association files below as JSON over HTTPS without redirects on the relying party domain. Replace the examples with the identifiers and signing information for your build.

- **Android** — Publish [Digital Asset Links](https://developer.android.com/identity/credential-manager/prerequisites) at `/.well-known/assetlinks.json`. Use the app signing certificate from Play App Signing for Play installations. Set the API variable `REPTILE_ANDROID_ORIGINS` to `android:apk-key-hash:` followed by the unpadded base64url encoding of the same 32 SHA-256 fingerprint bytes. Separate multiple trusted origins with commas. Restart the API after changing the value.

```json
[
  {
    "relation": ["delegate_permission/common.get_login_creds"],
    "target": {
      "namespace": "android_app",
      "package_name": "dev.reedus.reptile",
      "sha256_cert_fingerprints": ["YOUR_COLON_SEPARATED_SHA256_FINGERPRINT"]
    }
  }
]
```

- **iOS** — Enable [Associated Domains](https://developer.apple.com/documentation/xcode/supporting-associated-domains) for the App ID and provisioning profile. On the App target, set the Xcode build settings `REPTILE_PASSKEY_ENTITLEMENTS=App/Passkeys.entitlements` and `REPTILE_PASSKEY_RP_ID=app.example.com`. If you already use custom entitlements, merge the webcredentials entry into that file. Publish `/.well-known/apple-app-site-association` with your application identifier.

```json
{
  "webcredentials": { "apps": ["TEAMID.dev.reedus.reptile"] }
}
```

## Client addresses and rate limits

By default, the API groups requests by the direct connection address and ignores client-IP headers. This applies to both web and native apps. The rate limiter keeps quotas in process memory, grouping IPv4 clients by address and IPv6 clients by /64. Restarts reset the counters. Separate API replicas have independent counters.

When a reverse proxy connects to the API, all users behind it can share one quota. To separate them, configure **both** settings on the API host in `infra/.env` or `infra/server/.env`. Leave both blank unless the last proxy has a dedicated, stable peer address and replaces the selected header with a single verified client IP. The example uses a documentation address.

```dotenv
REPTILE_TRUSTED_PROXIES=192.0.2.10
REPTILE_CLIENT_IP_HEADER=X-Real-IP
```

| Ingress                               | Operator checks                                                                                                                                                                                                                                                                                                |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Direct connection                     | Leave both settings blank.                                                                                                                                                                                                                                                                                     |
| Reverse proxy                         | List the exact socket peer addresses seen by the API, separated by commas. Select `X-Real-IP` or `X-Forwarded-For` only if the proxy overwrites it with one address. Header chains are ignored.                                                                                                                |
| Cloudflare Tunnel                     | Use `CF-Connecting-IP` only when the immediate peer is a dedicated connector or controlled proxy and every path through it enforces [Cloudflare's client address semantics](https://developers.cloudflare.com/fundamentals/reference/http-headers/#cf-connecting-ip). Review Workers and any alternate routes. |
| Docker bridge or shared proxy network | Network membership alone grants no trust. If other clients can appear as the same gateway address, leave trust off until the proxy has an isolated path. Check address assignments after container recreation.                                                                                                 |

The API accepts literal IPv4 and IPv6 peers only. Partial configuration, hostnames, wildcards, CIDR ranges and unspecified addresses stop startup. Missing, invalid or multi-address headers fall back to the socket peer. Only rate limiting uses the selected address. It never sets the request origin, host, protocol or account identity. The API event writer omits addresses.

**Rollout.** Recreate the API with the chosen settings in staging. Confirm two controlled clients from distinct networks receive independent remaining quotas on the same limited route. Check that the normal app sign-in and sync flows still work. If the network path changes, clear both settings and recreate the API until you can verify the new peer.

## API operational events

The API writes one JSON object per event to stdout. Routine Fastify access logging stays off. For the standalone stack, inspect recent events with `docker compose --env-file infra/server/.env -f infra/server/compose.yml logs --no-log-prefix --tail 100 server`.

Schema 1 includes a UTC `time`, server `version`, `level` and `event`. Errors include a fixed `code`. A startup check that detects a changed migration produces an event like this.

```json
{
  "schema": 1,
  "time": "2026-12-30T04:17:21.035Z",
  "version": "0.13.0",
  "level": "error",
  "event": "db.migration.failed",
  "code": "MIGRATION_MISMATCH"
}
```

| Events                                                           | Meaning                                                                                       |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `api.started`, `api.stopped`                                     | Listening or gracefully stopped                                                               |
| `api.config.failed`, `api.startup.failed`, `api.shutdown.failed` | Invalid settings or failed startup or shutdown                                                |
| `api.status.failed`                                              | Private operations socket failed                                                              |
| `db.migration.completed`, `db.migration.failed`                  | Startup schema check and any pending migrations, including a successful check with no changes |
| `db.connection.lost`, `db.cleanup.failed`                        | Idle pool connection failure or failed account or sync cleanup                                |
| `account.request.failed`                                         | Server error in an authentication or account route                                            |
| `sync.push.failed`, `sync.pull.failed`                           | Server error while uploading or downloading changes                                           |
| `mail.delivery.failed`                                           | Asynchronous mail delivery failure                                                            |

The [event writer](src/events.ts) maps recognized causes to stable codes and uses `UNKNOWN` otherwise. It excludes exception text, SQL, request data, credentials and diary contents. For SMTP, `MAIL_SOCKET_FAILED` indicates a socket failure while `MAIL_AUTH_FAILED` indicates an authentication failure. Consumers should tolerate new events and codes within the same schema. Events can be dropped if stdout is blocked or broken. Reverse proxies, hosting providers and separate database log files have independent settings.

### Finding a failed request

Authentication, account and sync responses include a fresh server-generated `X-Request-ID`. The server ignores incoming IDs. Registration and password reset return an ID even when no email is sent. A `202` response only confirms acceptance. If delivery fails later, the mail event uses the original ID. Response bodies are unchanged.

Ask for the response ID and approximate time. Avoid collecting headers, screenshots of credentials or diary exports. Replace the sample ID below. For the standalone development stack, substitute `infra/server/compose.yml` for `infra/compose.api.yml`.

```sh
request_id=f24a93df-75be-4fd7-9cce-1b0dfbba5a63
docker compose -f infra/compose.api.yml logs --no-log-prefix --since 1h server |
  grep -F -- "$request_id"
```

Only the first logged failure in each group carries `requestId` and `durationMs`. The duration measures time to the request error or time spent attempting mail delivery. For a missing ID, check events around the reported time for a matching operation and a repeat or overflow summary. A summary cannot identify an individual request. Successful requests and routine denials have no individual log entry.

Five process-local counters track invalid requests (400, 413, 415), unauthorized requests (401), forbidden requests (403), conflicts (409) and rate limits (429). They contain no request or user identifiers, survive error-window resets and start over on process restart. They are internal only.

### Repeated errors and disk usage

The first recurring error starts a 60-second window in each API process. The API immediately writes the first event for each combination of event name and normalized error code, up to eight combinations. At the end of the window it writes one summary per repeated combination. For example, 500 identical failures produce the first error and a summary with `"repeated": 499`. A single `log.throttled` warning counts occurrences outside those eight groups in `suppressed`. Lifecycle and fatal startup or shutdown messages remain visible.

The deduplication window keeps only counters and fixed identifiers in memory. It clears them on expiry or graceful shutdown. There is no idle timer or periodic log write. A crash or blocked output can lose counts. Silence alone does not confirm recovery.

All supplied Compose services use Docker’s [local logging driver](https://docs.docker.com/engine/logging/drivers/local/). Each container keeps up to three files including the active one, rotating at 10 MB each by default. Change `REPTILE_LOG_MAX_SIZE` and `REPTILE_LOG_MAX_FILES` in the deployment’s Compose environment file to override these values. Recreate containers with the updated Compose configuration to apply changes. Save any needed logs first. The explicit local driver replaces the daemon default for these containers, so check existing log forwarding before rollout.

After startup, `./infra/run.sh` checks the active rotation settings. Run `./infra/check-logs.sh` to repeat the check without starting services, or add `--standalone` for the separate development stack. See the [logging inventory and operator checks](../../infra/LOGGING.md) for storage, permissions and troubleshooting.

Rotation limits retained container logs by size. It does not enforce deletion after a fixed number of days or limit PostgreSQL data, write-ahead logs or backups.
