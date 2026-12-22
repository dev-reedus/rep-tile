# PostgreSQL backups

Use this on the API host with Bash, Docker Compose and a running API. With `REPTILE_API_ENABLED=true` in `infra/.env`, the backup script uses the [self-hosted stack](../compose.api.yml). Otherwise it targets the [standalone API](../server/compose.yml). The archive includes accounts, authentication records and synced diaries. Offline-only data stays on devices. Store server configuration and recovery credentials separately.

## Set up once

From the checkout root, build the image and prepare the ignored credentials file.

```sh
docker build -t reptile-backup:17 infra/backup
(umask 077 && cp -n infra/backup/.env.example infra/backup/.env)
```

### Storage configuration

Choose a dedicated private repository. For S3-compatible storage, set `RESTIC_REPOSITORY` to `s3:https://ENDPOINT/BUCKET/postgres` and configure the region and storage credentials in `infra/backup/.env`. Grant access to list, read, write and prune objects in that bucket. Keep the restic password separate from the storage credentials and retain a recovery copy off the host.

### Example using Cloudflare R2 Standard

1. Create a dedicated private Standard bucket named `reptile-backups`. Leave public access and custom domains disabled. Do not apply object expiration rules to the repository. Restic manages retention, and old objects may still be required by newer snapshots.
2. Create an [R2 API token](https://developers.cloudflare.com/r2/api/tokens/) with **Object Read & Write** scoped only to this bucket. Restic needs deletion access for pruning. Copy the S3 access key ID and secret access key into `infra/backup/.env`.
3. Replace the example hostname in `RESTIC_REPOSITORY` with the bucket's S3 endpoint hostname. Keep the bucket name and `/postgres` prefix. EU jurisdiction buckets use `ACCOUNT_ID.eu.r2.cloudflarestorage.com`. Set [the R2 region](https://developers.cloudflare.com/r2/api/s3/api/) to `auto` using [restic's AWS_DEFAULT_REGION setting](https://restic.readthedocs.io/en/stable/030_preparing_a_new_repo.html).
4. Generate a separate restic password with `openssl rand -hex 32`. Save a copy outside the host with the repository address and recovery instructions. Use plain unquoted values in the file. Keep both server and backup environment files readable only by the operator.

Run `infra/backup/run.sh init` once for a new repository. For an existing repository, start with `snapshots` and check its identity before enabling pruning.

```sh
infra/backup/run.sh backup
infra/backup/run.sh snapshots
infra/backup/run.sh verify
```

The job streams a PostgreSQL 17 custom archive into encrypted restic storage. [Command streaming](https://restic.readthedocs.io/en/stable/040_backup.html) prevents a failed dump from publishing a partial snapshot. After success, [retention](https://restic.readthedocs.io/en/stable/060_forget.html) keeps snapshots within 30 days of the newest snapshot and prunes unused data. There is no monthly archive. Rebuild the backup image to apply this policy. The first successful run can remove older monthly snapshots. If backups or pruning stop, old copies can remain longer. Check storage provider object versions and retention locks separately.

## Logging

Keep routine web and API request logging disabled. Configure any reverse proxy, host and security provider to keep only necessary security events for seven days, then delete them. Exclude credentials, codes, cookies and request bodies. Check the actual retention at each provider before publishing the policy. The backup job does not manage those logs.

## Schedule and monitor

Example user crontab for a checkout in `/opt/rep-tile`. Set the path for the host and use the same Compose project and environment as the API.

```cron
PATH=/usr/local/bin:/usr/bin:/bin
15 2 2-31 * * /opt/rep-tile/infra/backup/run.sh backup
15 2 1 * * /opt/rep-tile/infra/backup/run.sh backup && /opt/rep-tile/infra/backup/run.sh verify
```

Alert on nonzero exits, a missing daily snapshot or a missed monthly drill. Check timestamps after downtime and rerun missed jobs. Rebuild the image when changing scripts or upgrading PostgreSQL.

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
