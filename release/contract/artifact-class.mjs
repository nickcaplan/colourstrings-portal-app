import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

export const PRELAUNCH_CLASS = 'shared-portal-prelaunch-v1';
// Reserved for an independently verified signed-in Portal and actual staff data adapter.
export const STAFF_CLASS = 'shared-portal-staff-v1';
export const markerPath = 'explore/release-contract.json';
export function assertSource(source) {
  assert.ok(typeof source === 'string' && /^[a-f0-9]{40}$/.test(source), 'Invalid release source');
}
export function expectedMarker(source) {
  assertSource(source);
  return {format:1,contract:PRELAUNCH_CLASS,source,backend:false,signIn:false,data:'fictional'};
}
export function writePrelaunchMarker(root, source) {
  writeFileSync(join(root,markerPath),`${JSON.stringify(expectedMarker(source))}\n`,{flag:'wx'});
}
export function verifyPrelaunchMarker(root, source) {
  const marker = readFileSync(join(root,markerPath),'utf8');
  assert.equal(marker,`${JSON.stringify(expectedMarker(source))}\n`,'Missing or mismatched shared prelaunch marker');
}
