#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")/.."
# This build is for the public fictional Portal, never the school accounts.
VITE_PORTAL_PUBLIC_LOCAL_PEOPLE=1 VITE_PORTAL_PUBLIC_SAMPLE_INVOICES=1 VITE_PORTAL_ADMISSIONS_REVIEW=1 \
  sh scripts/assemble-portal-entry.sh preview-release sign-in-off
proof=$(mktemp -d)
trap 'rm -rf "$proof"' EXIT
fingerprint() { (cd deploy && LC_ALL=C find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum); }
fingerprint > "$proof/before"
node scripts/check-staging-fiction.mjs
node qa/prelaunch-host-guard.cjs deploy
PORTAL_EXPECT_FINANCE=1 PORTAL_SMOKE_ORIGIN=https://colourstrings-portal-staging.pages.dev node qa/stable-staging-explore.cjs --candidate deploy
node qa/staging-direct-entry.cjs
node qa/admissions-browser.cjs
node qa/finance-routes.cjs
node qa/cosmetic-fixes.cjs
CSP_MODE=staging node qa/desktop-header-search.cjs
fingerprint > "$proof/after"
cmp "$proof/before" "$proof/after"
printf 'Checked source: %s\n' "$(git rev-parse HEAD)"
printf 'Artifact manifest: '
sha256sum < "$proof/after"
