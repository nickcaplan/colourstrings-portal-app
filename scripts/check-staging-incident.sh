#!/usr/bin/env bash
set -euo pipefail
: "${GITHUB_REPOSITORY:?}" "${GITHUB_RUN_NUMBER:?}"
[[ $GITHUB_RUN_NUMBER =~ ^[1-9][0-9]*$ ]]
api="repos/$GITHUB_REPOSITORY"
rows=$(gh api --paginate "$api/actions/workflows/publish-staging.yml/runs?branch=main&per_page=100" | jq -sr --argjson current "$GITHUB_RUN_NUMBER" '[.[].workflow_runs[] | select(.run_number<$current)] | sort_by(.run_number) | reverse | .[] | [.id,.run_attempt,.conclusion] | @tsv')
while IFS=$'\t' read -r id attempt conclusion; do
  [ -n "$id" ] || continue
  [[ $id =~ ^[1-9][0-9]*$ && $attempt =~ ^[1-9][0-9]*$ ]] || exit 1
  # The run listing changes after a rerun; attempt 1 is immutable and is the
  # only attempt allowed to upload. Missing evidence is a failure, not a pass.
  if [ "$attempt" != 1 ]; then
    conclusion=$(gh api "$api/actions/runs/$id/attempts/1" | jq -er --argjson id "$id" 'select(.id==$id and .run_attempt==1 and .status=="completed").conclusion')
  fi
  case "$conclusion" in
    failure|cancelled|timed_out|stale|action_required|startup_failure)
      [ "$id" = "${ACKNOWLEDGED_FAILURE:-}" ] || printf '%s\n' "$id"
      exit 0 ;;
    success|skipped|neutral) ;;
    *) echo 'Previous Staging run has no verified terminal conclusion.' >&2; exit 1 ;;
  esac
done <<< "$rows"
