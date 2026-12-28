#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# Empty override uses the built-in fictional fixture. No production or demo fetch.
printf '/* CI uses the app’s built-in fictional fixture. */\n' > "$work/demo-data.js"
sh scripts/assemble-demo.sh "$work/demo-data.js"
fingerprint() { (cd deploy && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum); }
fingerprint > "$work/before"
node scripts/check-ci-artifact.mjs
node qa/mobile-invoice-browser.mjs
fingerprint > "$work/after"
cmp "$work/before" "$work/after"
echo 'PASS exact assembled artifact unchanged after browser checks (checks only; no deploy).'

# The shared design rules (qa/design-rules.md) on the same assembled artifact.
# Its own test first, so a broken copy of the checks fails loudly.
node --test qa/screen-rules.test.mjs
node qa/screen-rules-portal.mjs

# Exercise the optional Staging-only build and prove it leaves the ordinary
# release artifacts unchanged. The fictional data comes from this checkout.
sh scripts/assemble-guest.sh "$work/demo-data.js"
node qa/guest-browser.cjs
fingerprint | grep -v -E '  \./(explore/|_headers$|_redirects$)' > "$work/guest-common"
grep -v -E '  \./(_headers$|_redirects$)' "$work/before" > "$work/standard-common"
cmp "$work/standard-common" "$work/guest-common"
printf '%s\n' 'PASS guest assembly leaves all shared Portal files unchanged.'
sh scripts/assemble-guest.sh --clean-origin
node scripts/check-staging-fiction.mjs
PORTAL_CLEAN_ORIGIN=1 node qa/guest-browser.cjs

# Protect the exact link already sent to readers, in the actual Staging release layout.
sh scripts/assemble-portal-entry.sh staging sign-in-off
node qa/stable-staging-explore.cjs --candidate deploy

node qa/colleague-browser.cjs
node qa/mobile-invoice-browser.mjs --guest
