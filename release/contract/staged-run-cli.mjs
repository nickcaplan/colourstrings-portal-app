import {spawnSync} from 'node:child_process';
import {readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {verifyReleaseManifest} from './release-manifest.mjs';
import {verifyPrelaunchMarker} from './artifact-class.mjs';
import {REPO,inspectGithub,inspectStagingProof} from './inspect-staged-run.mjs';

const [mode, directory] = process.argv.slice(2);
const options = {source:process.env.CANDIDATE_SHA,runId:process.env.STAGING_RUN_ID};
assert.ok(directory && (mode === 'collect' || mode === 'recheck') && process.env.GITHUB_REPOSITORY === REPO
  && process.env.GITHUB_REF === 'refs/heads/main' && process.env.GITHUB_RUN_ATTEMPT === '1');
function gh(path, maxBuffer=20_500_000) {
  const result = spawnSync('gh',['api','--hostname','github.com','--method','GET',path],{maxBuffer,timeout:90_000});
  assert.equal(result.status,0,'GitHub API GET failed');
  return result.stdout;
}
const hash = data => createHash('sha256').update(data).digest('hex');
const facts = await inspectGithub(path => JSON.parse(gh(path)), options);
if (mode === 'collect') {
  writeFileSync(`${directory}/selection.json`,JSON.stringify(facts),{flag:'wx'});
  for (const [name,{id,size,digest}] of Object.entries(facts.selected)) {
    const zip = gh(`repos/${REPO}/actions/artifacts/${id}/zip`);
    assert.ok(zip.length === size && hash(zip) === digest, `${name} download integrity mismatch`);
    writeFileSync(`${directory}/${name}.zip`,zip,{flag:'wx'});
  }
} else {
  assert.equal(JSON.stringify(facts),readFileSync(`${directory}/selection.json`,'utf8'), 'Provider release facts changed');
  const proof = inspectStagingProof(JSON.parse(readFileSync(`${directory}/staging-proof.json`,'utf8')),facts);
  verifyPrelaunchMarker(`${directory}/deploy`,facts.source);
  verifyReleaseManifest(`${directory}/deploy`,facts.source,proof.manifest);
  assert.equal(hash(readFileSync(`${directory}/portal-release.tar.gz`)),proof.archive, 'Sealed archive hash mismatch');
  console.log(`Exact reviewed Staging candidate: ${facts.source} / ${proof.archive} / run ${facts.runId} / receipt ${proof.receipt}. No Production upload.`);
}
