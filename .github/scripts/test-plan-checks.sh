#!/usr/bin/env bash
set -euo pipefail

output=$(mktemp)
trap 'rm -f "$output"' EXIT
export GITHUB_OUTPUT="$output" GITHUB_REPOSITORY=owner/repo GITHUB_REPOSITORY_OWNER=owner
export GITHUB_SHA=abc GITHUB_REF_NAME=feature DRAFT=false

# Simulate the runner's API and merge diff without network access.
gh() {
  [[ $pr_head != unavailable ]] || return 1
  echo "$pr_head"
}
git() {
  [[ $1 == diff ]] || return 1
  printf '%s\0' "${paths[@]}"
}
check_plan() {
  : > "$output"
  (GITHUB_EVENT_NAME=$1 GITHUB_REF=$2 source .github/scripts/plan-checks.sh)
  if [[ $(cat "$output") != "$(printf 'check=%s\ninfra=%s\nbrowser=%s' "$3" "$4" "$5")" ]]; then
    echo "Unexpected plan for $*" >&2
    cat "$output" >&2
    exit 1
  fi
}

pr_head=''
check_plan push refs/heads/feature true false false
pr_head=abc
check_plan push refs/heads/feature false false false
pr_head=unavailable
check_plan push refs/heads/feature true false false
check_plan push refs/heads/main true true false
check_plan push refs/tags/v1.0.0 true true true
check_plan workflow_dispatch refs/heads/feature true true true

paths=(README.md 'docs/some guide.md' CONTRIBUTING.md apps/client/README.md apps/server/README.md
  packages/exercise-data/README.md infra/README.md infra/LOGGING.md)
check_plan pull_request refs/pull/42/merge true true false
paths+=(apps/client/src/styles.css)
check_plan pull_request refs/pull/42/merge true true true
DRAFT=true check_plan pull_request refs/pull/42/merge true true false
