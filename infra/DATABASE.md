# PostgreSQL roles

[Self-hosting](README.md) · [API](../apps/server/README.md) · [Recovery](backup/README.md)

Run `./infra/admin.sh grants` from the checkout root over SSH to inspect the two deployment logins. The command reads PostgreSQL catalogs in a read-only transaction. It reports role flags, schema creation rights, table ownership and [effective table privileges](https://www.postgresql.org/docs/17/functions-info.html#FUNCTIONS-INFO-ACCESS-TABLE) for known RepTile tables. A missing role or table has no row. The report excludes passwords, query text and diary contents. Check the active deployment settings separately to identify which services use each login.

## Access inventory

The [PostgreSQL image](https://hub.docker.com/_/postgres) initializes `reptile` as a superuser on a new volume. Existing installations may have different grants. Both Docker stacks use the following connections.

| Consumer                                                 | Login                   | Access                                                                                    |
| -------------------------------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------- |
| API pool and hourly cleanup                              | `reptile_runtime`       | Read migration history and perform the application operations listed below                |
| Migration job                                            | `reptile`               | Apply schema changes and grant access in one transaction on the internal database network |
| SSH status                                               | API pool                | Read in-memory counters and run the existing schema readiness probe                       |
| SSH grants, stats, account lookup and confirmed deletion | `reptile`               | Privileged local database access through Docker                                           |
| Scheduled backup                                         | `reptile`               | Full owner credentials for the existing dump job                                          |
| Restore verifier                                         | Local temporary cluster | No connection to the deployed database                                                    |

The API can read, insert, update and delete users, codes, sessions and passkeys. It can read, insert and update refresh tokens and sync rows, insert sync receipts, and read, insert and delete passkey challenges. Account isolation still depends on the application. This step leaves the backup and SSH tools privileged. There is no separate monitoring login yet.

## Deploy or upgrade

Use matching Compose files and API images. The 0.13.0 image predates the migration command. Before upgrading a live installation, verify a recent [backup and restore](backup/README.md) on an isolated copy and keep the original Compose project and volume.

1. For self-hosting, edit the protected `infra/.env`. For the standalone development stack, use `infra/server/.env`. Web-only hosting needs neither password.
2. Keep the existing `REPTILE_DB_PASSWORD`. Generate it with `openssl rand -hex 32` only for a new database.
3. Generate a **different** 64-character hexadecimal value with `openssl rand -hex 32` for `REPTILE_RUNTIME_PASSWORD`. Keep this value on subsequent deployments. If you already provisioned `reptile_runtime`, use its existing password.
4. For self-hosting, run the following from the repository root. For standalone development, use the [local API instructions](../apps/server/README.md#local-development) and add `--standalone` before the admin command.

```sh
./infra/run.sh
./infra/admin.sh grants
./infra/admin.sh status
./infra/check-logs.sh
```

On first deployment the migration job creates `reptile_runtime` inside the migration transaction. A failure rolls back the new role and schema changes together. Later deployments authenticate the existing login, verify migration history, apply pending changes and refresh grants. A successful job exits with code zero before the API starts. The API checks its login and all migration versions and checksums before cleanup. Confirm readiness and test sign-in and sync with a disposable account.

## Password changes

Changing the environment file alone never rotates an existing password. If the migration job reports `DB_AUTH_FAILED`, check both configured passwords against your deployment records. For intentional rotation schedule downtime, use the owner's psql session to run `\password reptile_runtime`, update the protected runtime setting to match, then redeploy. Keep passwords out of command arguments and shell history.

The runtime role should have no memberships, schema creation rights or ownership of application tables. `UNSAFE_RUNTIME` indicates an invalid runtime password format, a reused owner password or an unsuitable role. Check for [legacy CREATE access through PUBLIC](https://www.postgresql.org/docs/17/ddl-schemas.html#DDL-SCHEMAS-PATTERNS) on upgraded clusters. Review existing objects and grants before changing permissions. The job adds grants and leaves unrelated privileges untouched. Use a dedicated database and a fresh role.

## Restore and rollback

The supplied backups omit grants and cluster logins. After restoring to a new cluster, run the launcher to recreate the missing login and reapply grants. The job also grants access when all migrations have already run.

For a rollback, verify schema compatibility with the earlier image first. Restore the earlier Compose files and image, retain the runtime password in your secure records for future upgrades and recreate the API with the original owner credentials. This restores the broader API permissions. Keep the volume and confirm readiness, sign-in and sync. A stopped migration container can remain after rollback. Never use `down -v` on a deployment.

To test with disposable local projects, run `bash infra/test-roles.sh PREFIX TAG [PREVIOUS_TAG]` with a locally built `PREFIX/server:TAG`. Supply a compatible previous image tag to test an actual version rollback. Without it, the test switches between both login modes using the same image.
