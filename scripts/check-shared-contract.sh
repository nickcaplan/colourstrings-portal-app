#!/usr/bin/env sh
# Reproduce the proposed Staging producer offline. No provider access.
set -eu
cd "$(dirname "$0")/.."
proof=$(mktemp -d)
trap 'rm -rf "$proof"' EXIT
node --test release/contract/*.test.mjs
PYTHONDONTWRITEBYTECODE=1 python release/contract/test-unpack-staged-run.py
VITE_PORTAL_STAGING_DIRECT_ENTRY=1 sh scripts/check-staging-release.sh
bash release/contract/seal-shared-prelaunch.sh seal "${PORTAL_SHARED_ARCHIVE:-$proof/portal-release.tar.gz}"
