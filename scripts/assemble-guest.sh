#!/bin/sh
# Assemble a local guest candidate beside the unchanged standard Portal.
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
if [ "${1:-}" = "--clean-origin" ]; then
  blank=$(mktemp)
  trap 'rm -f "$blank"' EXIT
  printf '/* Staging fixtures are compiled by the application. */\n' > "$blank"
  VITE_STAGING_FICTION=1 scripts/assemble-demo.sh "$blank"
else
  scripts/assemble-demo.sh "${1:?path to reviewed fictional dataset or --clean-origin}"
fi
for app in staff parents; do
  npm -w "apps/$app" exec -- vite build --mode portal-guest --base="/explore/$app/" --outDir "../../deploy/explore/$app" --emptyOutDir
done
cp deploy/explore/staff/index.html deploy/explore/index.html
printf '%s\n' '{"format":1,"environment":"staging","data":"fictional","backend":false}' > deploy/explore/staging-guest.json
printf '\n/explore /explore/ 301\n' >> deploy/_redirects
# Mirror only the ordinary client-side route patterns. A broad wildcard also
# rewrites nested JS and CSS on Pages, even when those assets exist.
awk '$3 == "200" && $1 ~ /^\/(staff|parents)\// { print "/explore" $1, "/explore" $2, $3 }' scripts/demo-redirects.txt >> deploy/_redirects
cat >> deploy/_headers <<'HEADERS'
/explore/*
  Cache-Control: no-store
  Content-Security-Policy: default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src 'none'; form-action 'none'; object-src 'none'; base-uri 'self'
HEADERS
