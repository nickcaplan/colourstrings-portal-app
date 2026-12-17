import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inspectStagingProof, inspectStagingPages} from './inspect-staged-run.mjs';

const directory = process.argv[2];
const token = process.env.PORTAL_STAGE_PAGES_READ_TOKEN;
assert.ok(directory && token, 'A separately approved isolated Staging Pages read token is required');
const selection = JSON.parse(readFileSync(`${directory}/selection.json`,'utf8'));
const proof = inspectStagingProof(JSON.parse(readFileSync(`${directory}/staging-proof.json`,'utf8')),selection);
const reviewed = await inspectStagingPages(async path => {
  const response = await fetch(`https://api.cloudflare.com/client/v4/${path}`,{
    headers:{Authorization:`Bearer ${token}`},redirect:'error',signal:AbortSignal.timeout(9_000)
  });
  assert.equal(response.status,200,'Isolated Staging API check did not return 200');
  return response.json();
},proof);
console.log(`Isolated Staging canonical receipt confirmed: ${reviewed.receipt}`);
