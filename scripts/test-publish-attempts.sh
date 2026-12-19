#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Offline regression: no real provider credentials or network commands.
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
cat > "$work/gh" <<'MOCK'
#!/usr/bin/env bash
case "${!#}" in
  */publish.yml/runs\?*) echo '{"workflow_runs":[{"run_number":8,"id":113,"run_attempt":1,"conclusion":"success"},{"run_number":7,"id":1131,"run_attempt":2,"conclusion":"success"},{"run_number":6,"id":110,"run_attempt":1,"conclusion":"success"}]}' ;;
  */1131/attempts/1) [[ ${ATTEMPT_EVIDENCE:-yes} = yes ]] && echo '{"id":1131,"run_attempt":1,"status":"completed","conclusion":"failure"}' ;;
  *) exit 4;;
esac
MOCK
printf '#!/bin/sh\ntouch "%s/provider-called"\nexit 99\n' "$work" > "$work/curl"
chmod +x "$work/gh" "$work/curl"
export PATH="$work:$PATH" GITHUB_REPOSITORY=test/portal GITHUB_RUN_NUMBER=9
[ "$(bash scripts/check-publish-incident.sh)" = 1131 ]
[ -z "$(ACKNOWLEDGED_FAILURE=1131 bash scripts/check-publish-incident.sh)" ]
if ATTEMPT_EVIDENCE=no bash scripts/check-publish-incident.sh; then exit 1; fi
# GitHub rerun-all and rerun-failed both increment run_attempt. Rerun-failed
# may reuse the previous verify outputs, so the deploy guard is independent.
for rerun_mode in all failed-jobs; do
  grep -Fq "github.ref == 'refs/heads/main' && github.run_attempt == 1" .github/workflows/publish.yml
  grep -Fq "if: github.run_attempt == 1 && needs.verify.outputs.source != ''" .github/workflows/publish.yml
  grep -Fq '[ "$GITHUB_RUN_ATTEMPT" = 1 ]' .github/workflows/publish.yml
  grep -Fq "if: steps.final_gate.outputs.ready == 'true'" .github/workflows/publish.yml
  if GITHUB_RUN_ATTEMPT=2 CLOUDFLARE_ACCOUNT_ID=00000000000000000000000000000000 CLOUDFLARE_API_TOKEN=offline-test CANDIDATE_SHA=0000000000000000000000000000000000000000 bash scripts/publish-pages.sh upload; then exit 1; fi
  [ ! -e "$work/provider-called" ]
  printf '%s rerun refused before any provider request\n' "$rerun_mode"
done
