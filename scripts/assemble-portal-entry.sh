#!/bin/sh
# Public release toggle. Never inject a runtime configuration or any school data.
set -eu
cd "$(dirname "$0")/.."
target=${1:?use staging, production or preview-release}
setting=${2:?use sign-in-on or sign-in-off}
case "$target" in staging|production|preview-release) ;;
  *) exit 2 ;;
esac
case "$target:$setting" in
  preview-release:sign-in-off) export VITE_PORTAL_SHARED_PRELAUNCH=1; build_target=staging ;;
  preview-release:*) exit 2 ;;
  *) build_target=$target ;;
esac
if { [ "${VITE_PORTAL_PUBLIC_LOCAL_PEOPLE:-0}" != 0 ] || [ "${VITE_PORTAL_PUBLIC_SAMPLE_INVOICES:-0}" != 0 ]; } && [ "$target:$setting" != preview-release:sign-in-off ]; then
  echo "Public browser-local features require the fictional shared preview with sign-in off." >&2
  exit 2
fi
if [ "${VITE_PORTAL_CONTRACT_CANDIDATE:-0}" = 1 ]; then
  [ "$target:$setting" = preview-release:sign-in-off ] && [ "${VITE_PORTAL_ADMISSIONS_REVIEW:-0}" = 1 ] || exit 2
fi
if [ "${VITE_PORTAL_ADMISSIONS_REVIEW:-0}" = 1 ]; then
  [ "$target:$setting" = preview-release:sign-in-off ] && [ "${VITE_PORTAL_STAGING_DIRECT_ENTRY:-0}" = 1 ] || exit 2
fi
case "$setting" in
  sign-in-on)
    if [ "$target" = staging ]; then
      sh scripts/assemble-guest.sh --clean-origin
    else
      safe=$(mktemp)
      trap 'rm -f "$safe"' EXIT
      printf '/* Staging fixtures are compiled by the application. */\n' > "$safe"
      VITE_STAGING_FICTION=1 sh scripts/assemble-demo.sh "$safe"
    fi
    ;;
  sign-in-off)
    export VITE_PORTAL_PUBLIC_ENTRY=1 VITE_PORTAL_GUEST_TARGET="$build_target"
    sh scripts/assemble-guest.sh --clean-origin
    rm -rf deploy/staff deploy/parents deploy/explore/staging-guest.json
    printf '{"format":1,"environment":"%s","data":"fictional","backend":false,"entry":"guest-only","signIn":false}\n' "$target" > deploy/explore/guest-config.json
    { printf '/ /explore/ 302\n/staff /explore/ 302\n/staff/* /explore/ 302\n/parents /explore/ 302\n/parents/* /explore/ 302\n'; awk '$1 ~ /^\/explore/ || $1 == "/guide" {print}' deploy/_redirects; } > deploy/_entry_redirects
    mv deploy/_entry_redirects deploy/_redirects
    if [ "$build_target" = staging ]; then
      # Cloudflare canonicalises index.html; a rewrite to it can leave Finance at 404.
      mkdir -p deploy/explore/finance
      cp deploy/explore/staff/index.html deploy/explore/finance/index.html
      printf '/explore/finance /explore/finance/ 301\n' >> deploy/_redirects
      for section in balances exceptions reminders deposits extras staff bursary; do
        printf '/explore/finance/%s /explore/finance/ 200\n/explore/finance/%s/ /explore/finance/ 200\n' "$section" "$section" >> deploy/_redirects
      done
    fi
    ;;
  *) exit 2 ;;
esac
if [ "${VITE_PORTAL_STAGING_DIRECT_ENTRY:-0}" = 1 ]; then
  [ "$target:$setting" = 'preview-release:sign-in-off' ] || exit 2
  # Pages reads these rules only at the root. Nested Vite demo rules are inert and not uploadable.
  rm -f deploy/explore/staff/_redirects deploy/explore/parents/_redirects
  sed -i.bak '/X-Robots-Tag/a\
  X-Content-Type-Options: nosniff\
  Referrer-Policy: strict-origin-when-cross-origin
' deploy/_headers
  sed -i.bak "s/form-action 'none'; object-src/form-action 'none'; worker-src 'self'; object-src/" deploy/_headers
  rm -f deploy/_headers.bak
  # Preserve Office People deep links even if Pages doesn't apply the rewrite.
  mkdir -p deploy/explore/staff/people
  cp deploy/explore/staff/index.html deploy/explore/staff/people/index.html
  mkdir -p deploy/explore/staff/teacher-contacts
  cp deploy/explore/staff/index.html deploy/explore/staff/teacher-contacts/index.html
fi
if [ "${VITE_PORTAL_ADMISSIONS_REVIEW:-0}" = 1 ]; then
  mkdir -p deploy/explore/admissions/guide
  cp deploy/explore/staff/index.html deploy/explore/admissions/index.html
  cp deploy/explore/admissions/index.html deploy/explore/admissions/guide/index.html
  printf '/explore/admissions /explore/admissions/ 301\n/explore/admissions/guide /explore/admissions/guide/ 301\n' >> deploy/_redirects
fi
node scripts/check-staging-fiction.mjs
