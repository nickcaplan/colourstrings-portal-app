#!/usr/bin/env bash
# Needs Supabase CLI v3.6.0 native runtime, psql, Node 22, npm ci and Chromium/Playwright.
set -euo pipefail
umask 077
repo=$(cd "$(dirname "$0")/../.." && pwd)
cli=${SUPABASE_CLI:-supabase}
work=$(mktemp -d)
export SUPABASE_HOME="$work/home"
mkdir -p "$SUPABASE_HOME"
unset SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD SUPABASE_PROJECT_ID SUPABASE_PROJECT_REF
stack="portal-parity-$(date +%s)-$$"
: "${SUPABASE_EXPERIMENTAL_STACK_ENABLED:=1}"
export SUPABASE_EXPERIMENTAL_STACK_ENABLED
cleanup(){
  if [[ -n ${server:-} ]]; then kill "$server"; wait "$server" || :; fi
  if [[ ${attempted:-0} == 1 ]]; then "$cli" --workdir "$work" stack destroy --stack "$stack" --yes; fi
  rm -rf "$work"
}
trap cleanup EXIT
mkdir -p "$work/supabase/migrations"; cp "$repo"/supabase/migrations/000{1,2,3,4}_*.sql "$work/supabase/migrations/"
cat > "$work/supabase/config.toml" <<CONFIG
project_id = "$stack"
[experimental]
stack = true
[auth]
enabled = true
site_url = "http://127.0.0.1:5201"
enable_signup = false
CONFIG
attempted=1
"$cli" --workdir "$work" start --runtime native --stack "$stack" --eager -x realtime,storage,functions,studio,analytics,pooler > "$work/start.log" 2>&1 || { tail -15 "$work/start.log"; exit 1; }
"$cli" --workdir "$work" status --env --stack "$stack" > "$work/status.env"
cd "$repo"
printf 'Source revision: '; git rev-parse HEAD 2>/dev/null || printf '(archive checkout)\n'
printf 'Exact migration fingerprints (SHA-256):\n'
(cd "$work/supabase/migrations" && sha256sum ./*.sql)
node --env-file="$work/status.env" staging/parity/seed.mjs
for side in staff parents; do npm -w "apps/$side" exec -- vite build --mode portal-parity --base="/$side/" --outDir "$work/build/$side" --emptyOutDir; done
printf 'Exact served Staff and Parent build files (SHA-256):\n'
(cd "$work/build" && find staff parents -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum)
node staging/parity/build-seal.mjs create "$work/build" "$work/build-manifest.json"
node --env-file="$work/status.env" staging/parity/serve.mjs "$work/build" > "$work/server.log" 2>&1 & server=$!
for i in {1..30}; do grep -q 'ready' "$work/server.log" && break; kill -0 "$server"; sleep .1; done
PORTAL_ORIGIN=http://127.0.0.1:5201 node --env-file="$work/status.env" staging/parity/portal.browser.check.mjs
node staging/parity/build-seal.mjs verify "$work/build" "$work/build-manifest.json"
# Optional evidence for CI. Only the sealed local parity slice, no env or local credentials.
if [[ -n ${PORTAL_PARITY_EXPORT:-} ]]; then
  mkdir -p "$PORTAL_PARITY_EXPORT"
  cp "$work/build-manifest.json" "$PORTAL_PARITY_EXPORT/"
  tar -C "$work/build" -cf "$PORTAL_PARITY_EXPORT/portal-parity-local.tar" staff parents
  printf 'source=%s\nrun=%s\nattempt=%s\n' "$(git rev-parse HEAD)" "${GITHUB_RUN_ID:-local}" "${GITHUB_RUN_ATTEMPT:-1}" > "$PORTAL_PARITY_EXPORT/provenance.txt"
  (cd "$work/supabase/migrations" && sha256sum ./*.sql) >> "$PORTAL_PARITY_EXPORT/provenance.txt"
  (cd "$PORTAL_PARITY_EXPORT" && sha256sum portal-parity-local.tar build-manifest.json provenance.txt > SHA256SUMS)
  mkdir "$work/recheck"
  tar -C "$work/recheck" -xf "$PORTAL_PARITY_EXPORT/portal-parity-local.tar"
  node staging/parity/build-seal.mjs verify "$work/recheck" "$work/build-manifest.json"
fi
