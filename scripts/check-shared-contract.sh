#!/usr/bin/env sh
# Offline contract review only. This is not a publish workflow and has no provider access.
set -eu
cd "$(dirname "$0")/.."
review=$(mktemp -d)
trap 'rm -rf "$review"' EXIT
node --test release/contract/verified-release.test.mjs
VITE_PORTAL_CONTRACT_CANDIDATE=1 VITE_PORTAL_STAGING_DIRECT_ENTRY=1 \
  VITE_PORTAL_PUBLIC_LOCAL_PEOPLE=1 VITE_PORTAL_PUBLIC_SAMPLE_INVOICES=1 VITE_PORTAL_ADMISSIONS_REVIEW=1 \
  sh scripts/assemble-portal-entry.sh preview-release sign-in-off
node scripts/check-staging-fiction.mjs
tar --sort=name --mtime='UTC 2020-01-01' --owner=0 --group=0 --numeric-owner -czf "$review/candidate.tar.gz" deploy
sha256sum "$review/candidate.tar.gz"
for name in colourstrings-portal-staging.pages.dev colourstrings-portal.pages.dev; do
  mkdir "$review/$name"
  tar -xzf "$review/candidate.tar.gz" -C "$review/$name"
  PORTAL_TEST_CONTRACT_CANDIDATE=1 PORTAL_ADMISSIONS_HOSTED=0 PORTAL_TEST_CONTRACT_ORIGIN="https://$name" \
    PORTAL_CANDIDATE="$review/$name/deploy" PORTAL_PROOF="${PORTAL_SHARED_PROOF:-/tmp/portal-contract-proof}/$name" \
    node qa/admissions-browser.cjs
  diff -qr deploy "$review/$name/deploy"
done
