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
    { printf '/ /explore/ 302\n/staff /explore/ 302\n/staff/* /explore/ 302\n/parents /explore/ 302\n/parents/* /explore/ 302\n'; awk '$1 ~ /^\/explore/ {print}' deploy/_redirects; } > deploy/_entry_redirects
    mv deploy/_entry_redirects deploy/_redirects
    if [ "$build_target" = staging ]; then
      # Cloudflare canonicalises index.html; a rewrite to it can leave Finance at 404.
      mkdir -p deploy/explore/finance
      cp deploy/explore/staff/index.html deploy/explore/finance/index.html
      printf '/explore/finance /explore/finance/ 301\n' >> deploy/_redirects
    fi
    ;;
  *) exit 2 ;;
esac
node scripts/check-staging-fiction.mjs
