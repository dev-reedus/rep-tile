#!/usr/bin/env bash
set -euo pipefail

check=true
infra=false
browser=false

case "$GITHUB_EVENT_NAME:$GITHUB_REF" in
  push:refs/tags/v* | workflow_dispatch:*)
    infra=true
    browser=true
    ;;
  push:refs/heads/main)
    infra=true
    ;;
  push:refs/heads/*)
    # A same-repository PR runs the checks on GitHub's merge commit.
    # If GitHub's API is unavailable, keep running the fast checks.
    if open_pr=$(gh api --method GET "repos/$GITHUB_REPOSITORY/pulls" \
      -f state=open -f base=main -f "head=$GITHUB_REPOSITORY_OWNER:$GITHUB_REF_NAME" \
      --jq '.[].head.sha') && grep -Fxq "$GITHUB_SHA" <<< "$open_pr"; then
      check=false
    fi
    ;;
  pull_request:*)
    infra=true
    if [[ "$DRAFT" == false ]]; then
      # Compare the prospective merge with its base. Include both sides of
      # renames so moving code into docs cannot hide a code deletion.
      files=$(mktemp)
      trap 'rm -f "$files"' EXIT
      git diff --no-renames --name-only -z HEAD^1 HEAD > "$files"
      while IFS= read -r -d '' path; do
        case "$path" in
          docs/* | README.md | */README.md | CONTRIBUTING.md | infra/LOGGING.md | CHANGELOG.md | PRIVACY.md | AGENT.md | LICENSE) ;;
          *) browser=true; break ;;
        esac
      done < "$files"
    fi
    ;;
  *) exit 1 ;;
esac

printf 'check=%s\ninfra=%s\nbrowser=%s\n' "$check" "$infra" "$browser" >> "$GITHUB_OUTPUT"
