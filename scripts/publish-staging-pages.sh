#!/usr/bin/env bash
set -euo pipefail
: "${CLOUDFLARE_ACCOUNT_ID:?}" "${CLOUDFLARE_API_TOKEN:?}" "${CANDIDATE_SHA:?}"
[[ $CLOUDFLARE_ACCOUNT_ID =~ ^[a-f0-9]{32}$ && $CANDIDATE_SHA =~ ^[a-f0-9]{40}$ ]]
project_name=colourstrings-portal-staging
expected_account=49cac4875a4b364c85583039cb3a438f
[ "$CLOUDFLARE_ACCOUNT_ID" = "$expected_account" ] || { echo '::error::Publisher account does not match its release target.'; exit 1; }
api="https://api.cloudflare.com/client/v4/accounts/$expected_account/pages/projects/$project_name"
request(){ curl -fsS --max-time 9 -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" "$@"; }
project(){ request "$api" | jq -ec --arg name "$project_name" 'select(.success==true).result | select(.name==$name and .source==null and .production_branch=="main" and .uses_functions==false and .domains==[($name + ".pages.dev")])'; }
uuid(){ [[ $1 =~ ^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$ ]]; }
receipt(){ request "$api/deployments/$1" | jq -ec --arg id "$1" --arg src "$CANDIDATE_SHA" --arg name "$project_name" 'select(.success==true).result | select(.id==$id and .project_name==$name and .environment=="production" and .deployment_trigger.metadata.branch=="main" and .deployment_trigger.metadata.commit_hash==$src)'; }
case ${1:?} in
  upload)
    [ "${GITHUB_RUN_ATTEMPT:-}" = 1 ] || { echo '::error::Only attempt 1 may upload.'; exit 1; }
    old=$(project | jq -er .canonical_deployment.id); uuid "$old"
    echo "old=$old" >> "$GITHUB_OUTPUT"
    output=$(mktemp); trap 'rm -f "$output"' EXIT
    result=0
    WRANGLER_SEND_METRICS=false WRANGLER_OUTPUT_FILE_PATH="$output" ./release/uploader/node_modules/.bin/wrangler pages deploy checked/deploy --project-name "$project_name" --branch main --commit-hash "$CANDIDATE_SHA" || result=$?
    capture=$(jq -sec --arg name "$project_name" 'map(select(.type=="pages-deploy" and .version==1 and .pages_project==$name)) | select(length==1) | .[0]' "$output") || { echo '::error::Upload outcome unknown: no exact Wrangler receipt. Inspect Cloudflare before releasing again.'; exit 1; }
    id=$(jq -er .deployment_id <<< "$capture"); uuid "$id"; [ "$id" != "$old" ]
    url=$(jq -er .url <<< "$capture"); [[ $url == "https://${id:0:8}.$project_name.pages.dev" ]]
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
    receipt "$PAGES_RECEIPT_ID" | jq -e '.latest_stage | .name=="deploy" and .status=="success"' >/dev/null
    [ "$(project | jq -er .canonical_deployment.id)" = "$PAGES_RECEIPT_ID" ]
    ;;
  *) exit 2;;
esac
