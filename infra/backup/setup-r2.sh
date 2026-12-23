#!/usr/bin/env bash
# First-time setup on the API host, for a dedicated empty R2 bucket.
set -euo pipefail
set +x
umask 077
cd "$(dirname "$0")"
fail() { echo "$1" >&2; exit 1; }

[[ ! -e .env && ! -L .env ]] || fail 'infra/backup/.env exists. Refusing to replace your recovery credentials. See README.md.'
[[ -t 0 ]] || fail 'Run setup in an interactive terminal on the API host.'
command -v openssl >/dev/null || fail 'Install openssl first.'
docker compose version >/dev/null
docker build -t reptile-backup:17 .
read -r -p 'R2 S3 API endpoint (https://...r2.cloudflarestorage.com): ' endpoint
endpoint=${endpoint%/}
[[ $endpoint =~ ^https://[a-fA-F0-9]{32}(\.(eu|us|fedramp))?\.r2\.cloudflarestorage\.com$ ]] ||
  fail 'Enter the HTTPS S3 endpoint for the bucket jurisdiction, without a bucket or path.'
read -r -p 'Private bucket name [reptile-backups]: ' bucket
bucket=${bucket:-reptile-backups}
[[ $bucket =~ ^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$ ]] || fail 'Invalid bucket name.'
read -rs -p 'Bucket-scoped S3 access key ID: ' access; echo
read -rs -p 'S3 secret access key: ' secret; echo
[[ $access =~ ^[a-zA-Z0-9]+$ && $secret =~ ^[a-zA-Z0-9+/=_-]+$ ]] ||
  fail 'Enter the R2 S3 credentials, not the Cloudflare API bearer token.'
password=$(openssl rand -hex 32)
[[ ${#password} == 64 ]] || fail 'Could not generate the repository password.'
# Create the file exclusively. Never print secrets or pass them on command lines.
(
  set -C
  printf '%s\n' "RESTIC_REPOSITORY=s3:$endpoint/$bucket/postgres" \
    'AWS_DEFAULT_REGION=auto' "RESTIC_PASSWORD=$password" \
    "AWS_ACCESS_KEY_ID=$access" "AWS_SECRET_ACCESS_KEY=$secret" > .env
)
unset password access secret
echo "Prepared $endpoint/$bucket/postgres in infra/backup/.env (mode 600)."
echo 'Save the repository address and RESTIC_PASSWORD from this file in a secure off-host vault.'
echo 'Use another private terminal. Losing the password makes the backups unrecoverable.'
read -r -p 'Type INIT after saving the password to create the repository: ' answer
[[ $answer == INIT ]] || fail 'Stopped before initialization. Your .env was saved. See README.md to resume.'
./run.sh init
echo 'Repository initialized. Run ./infra/run.sh from the repo root to start the scheduler and initial restore drill.'
