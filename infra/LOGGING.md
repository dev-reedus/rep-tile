# RepTile logging and retention checks

Use this guide on each deployment. It describes the repository defaults. Record the active host, collector and provider policies separately in a restricted operator record. Keep log samples, credentials, full Compose output and user identifiers out of that record.

## Verify the running containers

After `./infra/run.sh` starts the configured services, it checks the running containers against the expected Docker logging driver, maximum file size and file count. A failed check exits nonzero and leaves the services running. The check is read-only. To repeat it from the checkout root, use the same Docker context, project name, environment and Docker permissions as the deployment.

```sh
./infra/check-logs.sh
```

For the separate development stack in `infra/server`, use `./infra/check-logs.sh --standalone`. Run only the command for the stack in question. Expected output includes a line such as `OK server uses local rotation (3 files at 10m each).`

- **No running container.** Check the selected project, enabled services and `docker compose ps` using the deployment's Compose files. Check startup failures before trying to recreate anything.
- **Unexpected settings.** Check whether the operator intentionally configured a different driver. Compare `REPTILE_LOG_MAX_SIZE` and `REPTILE_LOG_MAX_FILES` with the deployment settings. Shell overrides can change the expected values. Check external collectors before switching drivers.
- **Applying changes.** Preserve any diagnostic evidence needed for an incident, verify backups and schedule downtime if PostgreSQL must restart. Redeploy with the same project and volume names. Compose recreates containers when their logging configuration changes. A simple restart does not apply the new configuration. Never remove the data volume to fix rotation.
- **Limit of the check.** It checks running replicas and the successful exit of the API migration job. It does not inspect log contents, confirm application health, test backup recovery, measure physical disk writes or verify off-host storage.

Docker's [local driver](https://docs.docker.com/engine/logging/drivers/local/) rotates each container independently. Defaults are three files including the active file at 10 MB per file, roughly 30 MB per container before compression. Five running services have a nominal combined budget of 150 MB. Allow headroom for rotation, old containers and other workloads. Logs can survive for months at low volume. A 14-day maximum requires separate age-based expiry. Do not edit Docker-managed files directly.

## Output inventory

| Source                                                        | Destination and possible contents                                                                                                                                                               | Who can access it                                                                            | What removes it or needs checking                                                                                                                                                                                |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [API events](../apps/server/README.md#api-operational-events) | Server stdout in Docker. Service state, fixed failure codes, first failure request ID and duration, repeat counts. No routine request log.                                                      | Host and Docker operators, plus configured collectors                                        | Container rotation or removal. Denial totals reset on process restart. Deduplication counters clear after 60 seconds or graceful shutdown.                                                                       |
| [PostgreSQL](server/compose.yml)                              | Container output can include SQL, constraint details and data values. Check whether a separate file collector is enabled.                                                                       | Docker operators, database operators with server file access, external collectors            | Docker rotation covers container output only. Inspect file rotation and expiry separately. WAL, data files and snapshots have independent lifecycles.                                                            |
| [Web Nginx](web/nginx.conf)                                   | Access log disabled. Startup and error output can include paths, query strings and client addresses.                                                                                            | Docker and host operators, configured collectors                                             | Container rotation or removal for stdout and stderr. Check custom Nginx destinations separately.                                                                                                                 |
| Reverse proxy and Cloudflare Tunnel                           | Outside this Compose project. Proxy access and error logs, tunnel diagnostics, provider events and exports may contain IP addresses, URLs and request metadata.                                 | Proxy host operators, provider roles and export recipients                                   | Record the actual access settings and retention for each destination. Check host journal, proxy files, dashboards and exported copies separately.                                                                |
| [Scheduled backup and verifier](backup/compose.yml)           | Docker output includes job status, timing, storage errors and snapshot metadata. The scheduler volume holds completion markers. Restore diagnostics are temporary files in the isolated helper. | Docker operators and host administrators                                                     | Rotation covers worker output. Restore work files are removed by cleanup on normal exit. Check interrupted jobs and retained volumes. The [encrypted backup policy](backup/README.md) applies to snapshots only. |
| [Manual recovery](backup/run.sh)                              | One-off repository and verification containers disable Docker logging. A dump streams decrypted database bytes to the receiving pipe or file.                                                   | Operator and anyone with access to the receiving process, destination or terminal capture    | Keep dumps out of shell tracing, CI output and log collectors. Restrict redirected files and remove them through the recovery procedure. Docker rotation cannot remove these copies.                             |
| [CI](../.github/workflows/checks.yml)                         | GitHub Actions job logs, annotations and failed Playwright reports including traces. Traces can include request data, DOM snapshots and screenshots.                                            | Treat output as visible to repository readers. Restrict external artifact copies separately. | Failed Playwright artifacts request 14 days of retention. Check the repository or organization policy for workflow logs. Use synthetic data and revoke exposed secrets before cleaning up copies.                |
| Mail delivery and backup heartbeat                            | External delivery provider or SMTP logs and optional monitor history. Delivery metadata and heartbeat URLs may be sensitive.                                                                    | Hosts, provider administrators and anyone with monitor access                                | Verify provider retention, exports and recipients separately. Never include a heartbeat URL or verification code in support tickets.                                                                             |

## Host review

1. Confirm which operators have Docker, host, database and collector access. Review administrative SSH session recording and shell history. Use the prompts in [the admin tool](admin.sh) for account lookups.
2. Check PostgreSQL's active settings with an authorized database session. These queries return settings only. Review [PostgreSQL logging controls](https://www.postgresql.org/docs/17/runtime-config-logging.html) before changing any setting.

   ```sql
   SHOW log_destination;
   SHOW logging_collector;
   SHOW log_statement;
   SHOW log_min_error_statement;
   SHOW log_error_verbosity;
   SHOW log_parameter_max_length;
   SHOW log_parameter_max_length_on_error;
   ```

3. Confirm normal requests do not create API or web access records. Use a disposable staging account and a distinctive synthetic marker when checking proxy, SQL and mail paths. Avoid printing matching lines into another log. Verify a known failure against [the request ID procedure](../apps/server/README.md#finding-a-failed-request).
4. For every destination, record the review date, responsible operator, access roles, size cap, age limit, deletion mechanism and last successful verification. Mark unverified destinations as unknown. Repeat after changing hosting providers, collectors, ingress or backup configuration. Reconcile any new persistent collection with the [privacy policy](../PRIVACY.md) before rollout.
