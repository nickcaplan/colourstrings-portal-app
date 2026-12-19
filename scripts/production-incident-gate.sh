#!/usr/bin/env bash
set -euo pipefail
: "${GITHUB_OUTPUT:?}"
incident=$(bash scripts/check-publish-incident.sh)
if [[ -n "$incident" ]]; then
  [[ $incident =~ ^[1-9][0-9]*$ ]]
  # This is a deliberate no-write block, not a new release incident.
  printf '::warning::Production release blocked pending review of failed publish run %s\n' "$incident"
  exit 0
fi
printf 'ready=true\n' >> "$GITHUB_OUTPUT"
