import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {PRELAUNCH_CLASS, verifyPrelaunchMarker} from './artifact-class.mjs';
import {verifyReleaseManifest} from './release-manifest.mjs';
import {inspectStagingProof} from './inspect-staged-run.mjs';

const [archivePath, tree, proofPath] = process.argv.slice(2);
const {CANDIDATE_SHA:source, PAYLOAD_SHA:archive, GITHUB_RUN_ID:run, GITHUB_RUN_ATTEMPT:attempt, RECEIPT_ID:receipt, RECEIPT_URL:receipt_url} = process.env;
assert.equal(attempt,'1');
assert.equal(createHash('sha256').update(readFileSync(archivePath)).digest('hex'),archive);
verifyPrelaunchMarker(tree,source);
const manifest=verifyReleaseManifest(tree,source);
const proof=inspectStagingProof({format:3,contract:PRELAUNCH_CLASS,source,archive,manifest,run,receipt,receipt_url,attempt:1},{source,runId:run});
writeFileSync(proofPath,`${JSON.stringify(proof)}\n`,{flag:'wx'});
