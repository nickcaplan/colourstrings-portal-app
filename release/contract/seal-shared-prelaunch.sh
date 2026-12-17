#!/usr/bin/env bash
# Seal only the complete, already checked fictional prelaunch tree.
set -euo pipefail
case ${1:?Use seal or check} in seal|check) mode=$1;; *) exit 2;; esac
output=${2:?Archive path required}
[[ ! -e $output ]]
source=$(git rev-parse HEAD)
if [ "${CANDIDATE_SHA:-$source}" != "$source" ]; then exit 2; fi
node --input-type=module -e 'import {verifyPrelaunchMarker} from "./release/contract/artifact-class.mjs"; verifyPrelaunchMarker("deploy",process.argv[1]);' "$source"
node --input-type=module -e 'import {verifyReleaseManifest} from "./release/contract/release-manifest.mjs"; verifyReleaseManifest("deploy",process.argv[1]);' "$source"
# Absolute/unknown paths and non-file entries are also rejected by the staged-run reader.
if find deploy ! \( -type f -o -type d \) -print | grep -q .; then exit 2; fi
if [ "$mode" = check ]; then
  find deploy -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum > "$output"
else
  tar --sort=name --mtime='UTC 2020-01-01' --owner=0 --group=0 --numeric-owner -czf "$output" deploy
  sha256sum "$output"
fi
