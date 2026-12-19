#!/usr/bin/env bash
set -euo pipefail
: "${CLOUDFLARE_ACCOUNT_ID:?}" "${CLOUDFLARE_API_TOKEN:?}" "${CANDIDATE_SHA:?}"
[[ $CLOUDFLARE_ACCOUNT_ID =~ ^[a-f0-9]{32}$ && $CANDIDATE_SHA =~ ^[a-f0-9]{40}$ ]]
api="https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects/colourstrings-portal"
request(){ curl -fsS --max-time 9 -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" "$@"; }
project(){ request "$api" | jq -ec 'select(.success==true).result | select(.source==null and .production_branch=="main" and .uses_functions==false and .domains==["colourstrings-portal.pages.dev"])'; }
uuid(){ [[ $1 =~ ^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$ ]]; }
receipt(){ request "$api/deployments/$1" | jq -ec --arg id "$1" --arg src "$CANDIDATE_SHA" 'select(.success==true).result | select(.id==$id and .project_name=="colourstrings-portal" and .environment=="production" and .deployment_trigger.metadata.branch=="main" and .deployment_trigger.metadata.commit_hash==$src)'; }
case ${1:?} in
  upload)
    [ "${GITHUB_RUN_ATTEMPT:-}" = 1 ] || { echo '::error::Only attempt 1 may upload to production.'; exit 1; }
    old=$(project | jq -er .canonical_deployment.id); uuid "$old"
    # Confirm the rollback target belongs to this Production project and is readable
    # at its own immutable address. A friendly alias is not a rollback witness.
    old_url="https://${old:0:8}.colourstrings-portal.pages.dev"
    request "$api/deployments/$old" | jq -e --arg id "$old" --arg url "$old_url" '
      .success==true and (.result | .id==$id and .url==$url and .project_name=="colourstrings-portal"
      and .environment=="production" and .deployment_trigger.metadata.branch=="main"
      and .latest_stage.name=="deploy" and .latest_stage.status=="success")'
    prior_body=$(mktemp); trap 'rm -f "$prior_body"' EXIT
    code=$(curl -sS -o "$prior_body" --max-time 9 -w '%{http_code}' "$old_url/explore/")
    [[ $code == 200 && -s $prior_body ]]
    guide_code=$(curl -sS -o "$prior_body" --max-time 9 -w '%{http_code}' "$old_url/guide/")
    [[ $guide_code == 404 || ( $guide_code == 200 && -s $prior_body ) ]]
    rm -f "$prior_body"; trap - EXIT
    [ "$(project | jq -er .canonical_deployment.id)" = "$old" ]
    printf 'old=%s\nold_guide_status=%s\n' "$old" "$guide_code" >> "$GITHUB_OUTPUT"
    output=$(mktemp); trap 'rm -f "$output"' EXIT
    result=0
    WRANGLER_SEND_METRICS=false WRANGLER_OUTPUT_FILE_PATH="$output" ./release/uploader/node_modules/.bin/wrangler pages deploy checked/deploy --project-name colourstrings-portal --branch main --commit-hash "$CANDIDATE_SHA" || result=$?
    capture=$(jq -sec 'map(select(.type=="pages-deploy" and .version==1 and .pages_project=="colourstrings-portal")) | select(length==1) | .[0]' "$output") || { echo '::error::Upload outcome unknown: no exact Wrangler receipt. Inspect Cloudflare before releasing again.'; exit 1; }
    id=$(jq -er .deployment_id <<< "$capture"); uuid "$id"; [ "$id" != "$old" ]
    url=$(jq -er .url <<< "$capture"); [[ $url == "https://${id:0:8}.colourstrings-portal.pages.dev" ]]
    printf 'id=%s\nurl=%s\n' "$id" "$url" >> "$GITHUB_OUTPUT"
    [ "$result" -eq 0 ]
    ;;
  wait)
    uuid "$PAGES_RECEIPT_ID"
    for pause in 0 3 5 10 15 20 25; do
      sleep "$pause"
      status=$(receipt "$PAGES_RECEIPT_ID" | jq -er 'select(.url==env.PAGES_RECEIPT_URL).latest_stage | if .name=="deploy" then .status else "pending" end') || continue
      [ "$status" != failure ] || break
      if [ "$status" = success ] && [ "$(project | jq -er .canonical_deployment.id)" = "$PAGES_RECEIPT_ID" ]; then exit 0; fi
    done
    echo '::error::The exact Cloudflare receipt was not confirmed as promoted.'; exit 1
    ;;
  assert-current)
    uuid "$PAGES_RECEIPT_ID"
    [ "$(project | jq -er .canonical_deployment.id)" = "$PAGES_RECEIPT_ID" ]
    ;;
  rollback)
    uuid "$PAGES_PREVIOUS_ID"; uuid "$PAGES_RECEIPT_ID"; [ "$PAGES_PREVIOUS_ID" != "$PAGES_RECEIPT_ID" ]
    receipt "$PAGES_RECEIPT_ID" >/dev/null
    # Never overwrite a different deployment. The API has no conditional rollback,
    # so normal production changes must go through the serialized workflow only.
    [ "$(project | jq -er .canonical_deployment.id)" = "$PAGES_RECEIPT_ID" ]
    request -X POST "$api/deployments/$PAGES_PREVIOUS_ID/rollback" | jq -e '.success==true' >/dev/null
    for pause in 0 2 5 8; do
      sleep "$pause"
      if [ "$(project | jq -er .canonical_deployment.id)" = "$PAGES_PREVIOUS_ID" ]; then exit 0; fi
    done
    exit 1
    ;;
  *) exit 2;;
esac
