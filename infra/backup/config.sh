# Sourced by the launcher and manual backup commands. Never source credentials.
backup_file=$(dirname "${BASH_SOURCE[0]}")/.env
backup_fields=0
backup_enabled=true
if [[ -e $backup_file ]]; then
  [[ -f $backup_file && -r $backup_file ]] || { echo 'Cannot read infra/backup/.env' >&2; exit 1; }
  backup_fields=$(awk -F= '
    /^BACKUP_ENABLED=/ { if (seen[$1]++) exit 1 }
    /^(RESTIC_REPOSITORY|RESTIC_PASSWORD|AWS_ACCESS_KEY_ID|AWS_SECRET_ACCESS_KEY)=/ {
      if (seen[$1]++) exit 1
      value = substr($0, length($1) + 2)
      if (value ~ /[^[:space:]]/) count++
    }
    END { print count+0 }
  ' "$backup_file") || { echo 'Check infra/backup/.env for duplicate settings.' >&2; exit 1; }
  # A missing or blank switch keeps configured backups enabled.
  backup_enabled=$(sed -n 's/^BACKUP_ENABLED=//p' "$backup_file" | tr -d '[:space:]')
  backup_enabled=${backup_enabled:-true}
fi
case $backup_enabled in
  true|false) ;;
  *) echo 'BACKUP_ENABLED must be true or false in infra/backup/.env.' >&2; exit 1 ;;
esac
if [[ $backup_fields != 0 && $backup_fields != 4 ]]; then
  echo 'Incomplete backup configuration. Set the repository, encryption password and both S3 keys in infra/backup/.env.' >&2
  exit 1
fi
