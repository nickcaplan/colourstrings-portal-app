#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")/.."
# This build is for the public fictional Portal, never the school accounts.
VITE_PORTAL_CONTRACT_CANDIDATE=1 VITE_PORTAL_PUBLIC_LOCAL_PEOPLE=1 VITE_PORTAL_PUBLIC_SAMPLE_INVOICES=1 VITE_PORTAL_ADMISSIONS_REVIEW=1 \
  sh scripts/assemble-portal-entry.sh preview-release sign-in-off
source=$(git rev-parse HEAD)
node --input-type=module -e 'import {writePrelaunchMarker} from "./release/contract/artifact-class.mjs"; writePrelaunchMarker("deploy",process.argv[1]);' "$source"
node --input-type=module -e 'import {writeReleaseManifest} from "./release/contract/release-manifest.mjs"; writeReleaseManifest("deploy",process.argv[1]);' "$source"
proof=$(mktemp -d)
trap 'rm -rf "$proof"' EXIT
bash release/contract/seal-shared-prelaunch.sh check "$proof/before"
node scripts/check-staging-fiction.mjs
node qa/prelaunch-host-guard.cjs deploy
PORTAL_EXPECT_FINANCE=1 PORTAL_SMOKE_ORIGIN=https://colourstrings-portal-staging.pages.dev node qa/stable-staging-explore.cjs --candidate deploy
node qa/staging-direct-entry.cjs
node qa/guide-on-portal.cjs
for host in colourstrings-portal-staging.pages.dev colourstrings-portal.pages.dev; do
  PORTAL_TEST_CONTRACT_CANDIDATE=1 PORTAL_ADMISSIONS_HOSTED=0 PORTAL_TEST_CONTRACT_ORIGIN="https://$host" node qa/admissions-browser.cjs
done
node qa/staging-visible-copy.cjs
node qa/finance-routes.cjs
node qa/teacher-sample-invoice.cjs
node qa/mobile-menu-fit.cjs
node qa/menu-search.cjs
node qa/teacher-contacts.cjs
node qa/person-profiles.cjs
node qa/cosmetic-fixes.cjs
node qa/explore-heading-focus.cjs
node qa/cta-icon-side.cjs deploy
node qa/chunk-failure.cjs deploy
CSP_MODE=staging node qa/desktop-header-search.cjs
bash release/contract/seal-shared-prelaunch.sh check "$proof/after"
cmp "$proof/before" "$proof/after"
printf 'Checked source: %s\n' "$source"
printf 'Artifact manifest: '
sha256sum < "$proof/after"
