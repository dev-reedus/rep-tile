# Sourced by admin.sh. Use the same Compose project as the other SSH commands.
migration_history() {
  local file digest version history='' hash
  if command -v sha256sum >/dev/null; then hash=(sha256sum)
  elif command -v shasum >/dev/null; then hash=(shasum -a 256)
  else return 1; fi
  for file in "$infra_dir"/../apps/server/src/[0-9][0-9][0-9]-*.sql; do
    [[ -f $file ]] || return 1
    version=${file##*/}
    version=${version%%-*}
    digest=$(sed $'s/\r$//' "$file" | "${hash[@]}") || return 1
    history+="${history:+,}$((10#$version))=${digest%% *}"
  done
  printf '%s' "$history"
}

disk_available() {
  # POSIX df -Pk. Show only capacity, never the device or mount path.
  awk 'NR == 2 && $4 ~ /^[0-9]+$/ && $2 > 0 {
    printf "%.2f GiB free (%.1f%%)\n", $4 / 1048576, 100 * $4 / $2
    found = 1
  } END { if (!found) exit 1 }'
}

database_status() {
  local expected report host volume failed=0
  echo 'RepTile — Database health'
  expected=$(migration_history 2>/dev/null) || expected=''
  if report=$(db -At -v expected="$expected" < "$infra_dir/database-status.sql" 2>/dev/null); then
    printf '%s\n' "$report"
    [[ $report == *'matches checkout'* ]] || failed=1
  else
    if [[ $report == PostgreSQL* ]]; then
      printf '%s\n' "$report"
      echo 'Database report  incomplete (check locks, migration history and grants)'
    else
      echo 'PostgreSQL       unavailable (check database readiness and monitoring grants)'
    fi
    failed=1
  fi

  host=$(LC_ALL=C df -Pk "$infra_dir" 2>/dev/null | disk_available) || host=unavailable
  volume=$("${compose[@]}" exec -T postgres sh -c 'df -Pk "$PGDATA"' 2>/dev/null | disk_available) || volume=unavailable
  printf 'Checkout disk    %s\nDatabase disk    %s\n' "$host" "$volume"
  [[ $host != unavailable && $volume != unavailable ]] || failed=1

  "${compose[@]}" exec -T server node src/status.ts --database 2>/dev/null || {
    echo 'API readiness    unavailable'
    failed=1
  }
  return "$failed"
}
