# PostgreSQL backups

Use this on the API host with Bash, Docker Compose and a running API. With `REPTILE_API_ENABLED=true` in `infra/.env`, the backup script uses the [self-hosted stack](../compose.api.yml). Otherwise it targets the [standalone API](../server/compose.yml). The archive includes accounts, authentication records and synced diaries. Offline-only data stays on devices. Store server configuration and recovery credentials separately.

Manual recovery commands disable Docker logging on temporary repository and verification containers. The receiving end of a dump still sees decrypted data. Keep it out of terminal capture, CI logs and shared files. See the [logging inventory](../LOGGING.md#output-inventory).

## Optional remote storage

Remote backups are off by default. With no `infra/backup/.env` or blank repository and credentials, the launcher skips the backup image and starts no backup services. Partial configuration fails before contacting storage. The standalone development stack supports manual backups through `infra/backup/run.sh`. The automatic scheduler is part of the self-hosted API stack.

## New Cloudflare R2 bucket on a Raspberry Pi

Run the following commands from the checkout root on the Pi, as the same Linux user that runs the API. This user needs Docker and Compose access without an interactive password, a writable checkout, Bash and OpenSSL. Keep all secrets on the host or in a secure recovery vault.

1. In Cloudflare R2, create a **private Standard** bucket named `reptile-backups`. For EU storage, select the [European Union jurisdiction](https://developers.cloudflare.com/r2/reference/data-location/) when creating the bucket. Leave the public development URL and custom domains disabled. Do not expire individual objects with lifecycle rules. Restic can reuse old objects in new snapshots.
2. Create an [R2 API token](https://developers.cloudflare.com/r2/api/tokens/) with **Object Read & Write** scoped only to this bucket. Use the S3 access key ID and secret access key. The Cloudflare bearer token is not used. Pruning requires permission to delete objects.
3. Copy the S3 API endpoint for the bucket jurisdiction, without the bucket name. An EU endpoint looks like `https://ACCOUNT_ID.eu.r2.cloudflarestorage.com`. A default endpoint omits `.eu`. The script sets the [S3 region](https://developers.cloudflare.com/r2/api/s3/api/) to `auto` and uses the `postgres` prefix.

### Configure the environment file

Copy the template once. Use the dedicated backup file so the app does not receive the storage keys.

```sh
(umask 077 && cp -n infra/backup/.env.example infra/backup/.env)
chmod 600 infra/backup/.env
```

Edit `infra/backup/.env` privately. Use one unquoted value per line without spaces around the equals sign. Set `RESTIC_REPOSITORY` to the [restic S3 URL](https://restic.readthedocs.io/en/stable/030_preparing_a_new_repo.html) shown in the template with your own endpoint. Set `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` to the bucket credentials. For a new repository, generate a separate `RESTIC_PASSWORD` with `openssl rand -hex 32`. Save the repository address and encryption password in an off-host vault before continuing. For an existing repository, use the original password.

```sh
./infra/run.sh
```

### Alternative guided setup

If you haven't created the file yet, the optional helper prompts for the endpoint and keys, generates the encryption password and writes the same owner-only configuration. It refuses to overwrite an existing file.

```sh
./infra/backup/setup-r2.sh
```

Save `RESTIC_REPOSITORY` and `RESTIC_PASSWORD` in a secure vault outside the Pi. A replacement R2 key cannot recover a lost encryption password. Then run `./infra/run.sh` from the checkout root.

### First deployment and redeploys

The launcher builds the backup image and checks the configured repository before replacing running services. It initializes the repository only when restic reports [a missing repository (exit code 10)](https://restic.readthedocs.io/en/stable/075_scripting.html) at a location with no previous initialization or backup marker in the Compose state volume. The R2 bucket must already exist. Check the endpoint, bucket and prefix carefully, since a new prefix is a separate repository.

If access fails, correct the credentials or connectivity and rerun `./infra/run.sh`. Keep the original encryption password. If a previously used repository goes missing, investigate the storage and recovery options before proceeding. The local safeguard depends on preserving the backup state volume. Confirm the retention policy before connecting an existing repository.

For manual operations, use `./infra/backup/run.sh` with `backup`, `snapshots`, `check` or `verify`. A manual `verify` uses the latest snapshot unless you specify an ID.

The job streams a PostgreSQL 17 custom archive into encrypted restic storage. [Command streaming](https://restic.readthedocs.io/en/stable/040_backup.html) prevents a failed dump from publishing a partial snapshot. After success, [retention](https://restic.readthedocs.io/en/stable/060_forget.html) keeps snapshots within 30 days of the newest snapshot and prunes unused data. There is no monthly archive. The launcher rebuilds the backup image using the Docker build cache on each configured deployment. The first successful run can remove older monthly snapshots. If backups or pruning stop, old copies can remain longer. Check storage provider object versions and retention locks separately.

## Logging

Keep routine web and API request logging disabled. Configure any reverse proxy, host and security provider to keep only necessary security events for seven days, then delete them. Exclude credentials, codes, cookies and request bodies. Check the actual retention at each provider before publishing the policy. The backup job does not manage those logs.

## Schedule and monitor

No host cron or systemd timer is needed. Disable any earlier cron entry or user timer (`systemctl --user disable --now reptile-backup.timer`) to avoid duplicate jobs. Run `./infra/run.sh` with the API enabled and the backup settings filled in. The launcher includes two low-priority services. The scheduler sleeps between jobs. The restore helper waits on a private Unix socket, with no network or access to the production database, cloud credentials or Docker daemon.

The scheduler runs at **02:15 UTC**. On first startup or after missing a run it catches up once. A named volume records completed work per repository across deployments. The first cycle of each UTC month runs `restic check` and restores the latest archive. Failed steps get three retries 15 minutes apart. A failed prune, drill or heartbeat retries from the unfinished step. The scheduler records a successful upload before applying retention and runs pruning even if a previous attempt already removed expired snapshots. The app can start before the first backup finishes. Check for both `Restore verified` and `Backup cycle completed` in the logs.

```sh
# From the checkout root, for the default deployment project
docker compose --env-file infra/.env -f infra/compose.api.yml -f infra/backup/compose.yml logs --tail=40 backup backup-verify
./infra/backup/run.sh snapshots
```

For missed-run alerts, set `BACKUP_HEARTBEAT_URL` in `infra/backup/.env` to a private HTTPS success URL and redeploy. Configure an independent monitor to expect a daily GET with enough grace for the backup, retries and monthly drill. No diary content is sent. The external monitor can detect outages while the host is offline.

### Backup health

Run `./infra/admin.sh backup-status` over SSH from the deployed checkout. It reads the running scheduler's local state for its configured repository. It makes no storage requests. Manual operations, heartbeat delivery and current remote availability are outside the report. Use `./infra/backup/run.sh check` to check the repository directly.

The report shows the next regular run and the last successful completion time in UTC for each operation. Snapshot and prune are due daily. The isolated restore drill includes a repository check and is due on the first scheduled run of each UTC month.

- **Healthy** means the operation succeeded for the current period. The previous period counts until 03:15 UTC on the due date to allow for retries.
- **Stale** means a previous success exists and the grace period passed without a new success.
- **Never run** means there is no recorded result for this repository on this volume.
- **Failed** appears immediately after a failed attempt and persists until that same operation succeeds. Other successful operations cannot clear it.
- **Disabled** applies to all scheduled operations when storage is unconfigured, scheduling is switched off or the standalone stack is selected.

Healthy and intentionally disabled reports exit zero. Other states, an unavailable scheduler and a scheduler still running after configuration was disabled return nonzero. Redeploy with `./infra/run.sh` to apply configuration changes. Existing combined backup records count as both snapshot and prune successes until the first separate upload. Completion times come from state file modification times, so preserve timestamps when moving the volume.

### Stop or disable backups

- To take the whole deployment offline, run `./infra/run.sh --stop`. Restart with `./infra/run.sh`. With Docker running, active services restart after a reboot. Intentionally stopped services stay stopped.
- To disable only remote backups, keep the credentials in place and set `BACKUP_ENABLED=false` in `infra/backup/.env` and rerun `./infra/run.sh`. The launcher removes the old backup containers and keeps the named volumes. Editing the file alone does not stop running containers. While disabled, `backup` is skipped, but `snapshots`, `check`, `verify` and `dump` still work for recovery. Set it back to `true` and rerun the launcher to resume. A missing or blank value counts as `true`. Pause any external heartbeat monitor while backups are off.
- If managing Compose manually, include `-f backup/compose.yml` from `infra/` alongside the API files for both startup and shutdown. Stopping only the web or API container does not stop the scheduler. Pause external heartbeat monitoring during intentional downtime.
- Stopping the stack does not delete R2 objects. Pruning runs only after a successful backup. When retiring a deployment, review the retention and deletion obligations for the remaining snapshots and storage provider versions separately.

The drill streams the latest archive into a disposable PostgreSQL instance with networking disabled and no production volumes or credentials. Allow disk space for the restored database and WAL. The temporary database contains plaintext while running. The check requires a complete restore, the first three migrations, account and sync tables, and sync sequences within each user's cursor. It cannot prove every diary is complete.

## Recover a database

1. Stop API writes and preserve the original database. Choose a trusted snapshot with `infra/backup/run.sh snapshots` and run `infra/backup/run.sh verify ID`. [PostgreSQL restores execute SQL from the source](https://www.postgresql.org/docs/17/app-pgrestore.html).
2. Prepare a separate empty PostgreSQL 17 database in isolation. Set `RECOVERY_DATABASE_URL` to that database using the intended application owner. In Bash, replace `ID` with the verified snapshot ID.

   ```bash
   set -o pipefail
   infra/backup/run.sh dump ID |
     pg_restore --single-transaction --no-owner --no-acl --dbname="${RECOVERY_DATABASE_URL:?}"
   ```

3. Keep the recovered instance offline if either command fails. Before reconnecting clients, check migrations and sample diaries, invalidate restored sessions and codes, and reconcile subsequent password changes, account deletions and device writes. A rollback can leave device cursors ahead of the server. Keep writes paused until those clients can safely resync. Only then switch the API to the recovered database and check `/health`.

### Reconcile a rollback

Work on the isolated recovery database. Keep the original database and all client diaries intact until verification is complete.

1. Establish the snapshot time and the last known good write. Compare user IDs against a trusted later copy or independent records of completed deletions. Include in-app deletions as well as requests handled by support. An email address can belong to a replacement account, so reconcile by original UUID. Remove confirmed deleted accounts from the recovery copy before allowing logins. If the evidence is incomplete, keep affected accounts inaccessible until resolved.
2. Invalidate all recovered sessions and one-time codes. Deleting session rows also removes their refresh tokens. Reconcile later credential changes before enabling login. A password from the snapshot may have been revoked since then. Keep accounts with uncertain credentials blocked until ownership and recovery are verified.
3. Have affected users keep sync paused, finish active workouts and save a separate local JSON export from each device. Preserve unsynced edits. Compare client and server history, including deletions, before merging. An older local export can reintroduce deleted records.
4. A client with a cursor ahead of the restored server cannot resume normally. Even equal cursor values may describe different changes after a rollback. Signing out preserves the cursor. Avoid advancing the server counter manually. Restore the missing writes from a trusted source where available. Otherwise, reconcile the user's exports in a fresh, isolated profile and verify the resulting diary offline before linking it to the correct recovered account. A fresh profile starts sync at zero.
5. Test recovery with one controlled account first. Verify additions, edits and deletions on a second clean profile and confirm that the next sync has no unexpected changes. Keep stale devices offline until each has a verified backup and a reconciled replacement profile. Resume writes only after the account and diary checks pass. Record the recovery time and verify the next scheduled backup.
