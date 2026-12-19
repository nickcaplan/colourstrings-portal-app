#!/bin/sh
# Builds the deployable test site into ./deploy.
# Usage: scripts/assemble-demo.sh /path/to/demo-data.js
# demo-data.js is the deploy-only dataset (first names only). It is never committed.
set -e
DATA="${1:?path to demo-data.js}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
rm -rf dist-demo
npm run build:demo >/dev/null
rm -rf deploy && cp -r dist-demo deploy && cp "$DATA" deploy/demo-data.js
for a in staff parents; do
  sed -i.bak 's#<head>#<head><script src="/demo-data.js"></script>#' "deploy/$a/index.html" && rm "deploy/$a/index.html.bak"
done
printf '/*\n  X-Robots-Tag: noindex, nofollow\n' > deploy/_headers
echo "Built deploy/"
cp scripts/demo-redirects.txt deploy/_redirects
cp deploy/staff/404.html deploy/404.html
# Reuse the app’s existing mark, including the browser fallback at the site root.
cmp deploy/staff/favicon.ico deploy/parents/favicon.ico
cp deploy/staff/favicon.ico deploy/favicon.ico

node scripts/assemble-guide.mjs
printf '\n/guide /guide/ 301\n' >> deploy/_redirects
cat >> deploy/_headers <<'HEADERS'
/guide/*
  Cache-Control: no-store
  Content-Security-Policy: default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; frame-src 'none'; form-action 'none'; object-src 'none'; base-uri 'none'
HEADERS
