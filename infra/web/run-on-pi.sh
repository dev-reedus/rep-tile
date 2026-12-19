#!/usr/bin/env bash
# Keep the original Pi update workflow, including --no-pull and [port].
set -euo pipefail
exec "$(dirname "$0")/../run.sh" --pull "$@"
