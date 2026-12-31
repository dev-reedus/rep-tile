#!/usr/bin/env bash
# Install only for the current deployment user. No sudo or changes to Docker.
set -euo pipefail
cd "$(dirname "$0")"
unit_dir="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
mkdir -p "$unit_dir"
[[ $PWD =~ ^[a-zA-Z0-9_./-]+$ ]] || { echo 'Use a simple checkout path without spaces.' >&2; exit 1; }
./run.sh --status
cat > "$unit_dir/reptile-alerts.service" <<UNIT
[Unit]
Description=Check RepTile operational alerts

[Service]
Type=oneshot
ExecStart=$PWD/run.sh
UMask=0077
TimeoutStartSec=270
UNIT
cat > "$unit_dir/reptile-alerts.timer" <<'UNIT'
[Unit]
Description=Check RepTile every five minutes

[Timer]
OnStartupSec=1min
OnUnitActiveSec=5min
AccuracySec=15s

[Install]
WantedBy=timers.target
UNIT
systemctl --user daemon-reload
systemctl --user enable --now reptile-alerts.timer
