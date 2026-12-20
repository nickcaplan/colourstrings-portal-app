import assert from 'node:assert/strict';
import {PRELAUNCH_CLASS} from './artifact-class.mjs';

export const REPO = 'nickcaplan/colourstrings-portal-app';
const stage = 'colourstrings-portal-staging';
const sourcePattern = /^[a-f0-9]{40}$/;
const idPattern = /^[1-9]\d*$/;
const hashPattern = /^[a-f0-9]{64}$/;
const receiptPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[a-f0-9]{12}$/;

// The client must query the stated path at GitHub's authenticated API, never URLs in returned records.
export async function inspectGithub(gh, {source, runId}) {
  assert.ok(sourcePattern.test(source) && idPattern.test(runId), 'Invalid candidate identity');
  const base = `repos/${REPO}`;
  const [main, workflow, run, initial, pulls, artifacts, latest] = await Promise.all([
    gh(`${base}/branches/main`), gh(`${base}/actions/workflows/publish-staging.yml`),
    gh(`${base}/actions/runs/${runId}`), gh(`${base}/actions/runs/${runId}/attempts/1`),
    gh(`${base}/commits/${source}/pulls?per_page=100`), gh(`${base}/actions/runs/${runId}/artifacts?per_page=100`),
    gh(`${base}/actions/workflows/publish-staging.yml/runs?branch=main&per_page=1`),
  ]);
  assert.equal(main.commit?.sha, source, 'Main advanced');
  assert.ok(Array.isArray(pulls) && pulls.length < 100 && pulls.some(pr =>
    pr.merged_at && pr.base?.ref === 'main' && pr.base?.repo?.full_name === REPO && pr.merge_commit_sha === source), 'No exact merged PR');
  assert.ok(latest.workflow_runs?.length === 1 && String(latest.workflow_runs[0].id) === runId, 'A newer or unverified Staging run exists');
  assert.equal(workflow.path, '.github/workflows/publish-staging.yml');
  for (const record of [run, initial]) {
    assert.ok(String(record.id) === runId && record.repository?.full_name === REPO && record.head_repository?.full_name === REPO
      && record.workflow_id === workflow.id && record.path === workflow.path && record.head_branch === 'main' && record.head_sha === source
      && record.run_attempt === 1 && record.status === 'completed' && record.conclusion === 'success'
      && ['workflow_run','workflow_dispatch'].includes(record.event), 'Not an eligible first-attempt isolated Staging run');
  }
  const checks = await Promise.all(['ci.yml','parity.yml','release-candidate.yml'].map(async file => {
    const [wf, result] = await Promise.all([gh(`${base}/actions/workflows/${file}`),
      gh(`${base}/actions/workflows/${file}/runs?branch=main&event=push&head_sha=${source}&per_page=100`)]);
    assert.equal(wf.path, `.github/workflows/${file}`);
    assert.ok(result.total_count === 1 && result.workflow_runs?.length === 1, `Missing or ambiguous ${file} evidence`);
    const c = result.workflow_runs[0];
    assert.ok(c && c.workflow_id === wf.id && c.repository?.full_name === REPO && c.head_repository?.full_name === REPO
      && c.head_sha === source && c.head_branch === 'main' && c.event === 'push' && c.run_attempt === 1
      && c.status === 'completed' && c.conclusion === 'success', `${file} did not pass on first exact main attempt`);
    return {id:String(c.id),file};
  }));
  assert.ok(artifacts.total_count === artifacts.artifacts?.length && artifacts.total_count < 100, 'Incomplete artifact list');
  const selected = Object.fromEntries(['checked-portal-release','staging-proof'].map(name => {
    const matches = artifacts.artifacts.filter(a => a.name === name);
    assert.equal(matches.length,1,`Missing or ambiguous ${name}`);
    const [a] = matches;
    assert.ok(a.expired === false && Number.isSafeInteger(a.size_in_bytes) && a.size_in_bytes > 0 && a.size_in_bytes <= 20_000_000
      && String(a.workflow_run?.id) === runId && a.workflow_run?.head_sha === source && a.workflow_run?.head_branch === 'main'
      && idPattern.test(String(a.id)) && typeof a.digest === 'string' && a.digest.startsWith('sha256:') && hashPattern.test(a.digest.slice(7)),
    `Unusable ${name} artifact`);
    return [name,{id:String(a.id),size:a.size_in_bytes,digest:a.digest.slice(7)}];
  }));
  assert.notEqual(selected['checked-portal-release'].id,selected['staging-proof'].id);
  return {source,runId,checks,selected};
}

export function inspectStagingProof(proof, selection, {legacyAudit=false}={}) {
  const fields = ['source','archive','run','receipt','receipt_url','attempt'];
  if (!legacyAudit) fields.push('format','contract','manifest');
  fields.sort();
  assert.ok(proof && typeof proof === 'object' && !Array.isArray(proof) && Object.keys(proof).sort().join(',') === fields.join(','), 'Unexpected Staging proof fields');
  if (!legacyAudit) assert.ok(proof.format === 3 && proof.contract === PRELAUNCH_CLASS && typeof proof.manifest === 'string' && hashPattern.test(proof.manifest), 'Not a shared prelaunch archive proof');
  assert.ok(proof.source === selection.source && proof.run === selection.runId && proof.attempt === 1
    && hashPattern.test(proof.archive) && receiptPattern.test(proof.receipt), 'Staging proof identity mismatch');
  assert.equal(proof.receipt_url, `https://${proof.receipt.slice(0,8)}.${stage}.pages.dev`);
  return proof;
}

export async function inspectStagingPages(get, {source, receipt, receipt_url: expectedUrl}) {
  const base = `accounts/49cac4875a4b364c85583039cb3a438f/pages/projects/${stage}`;
  assert.ok(sourcePattern.test(source) && receiptPattern.test(receipt));
  const deployment = await get(`${base}/deployments/${receipt}`);
  const project = await get(base);
  const result = deployment?.result, target = project?.result;
  assert.ok(deployment?.success === true && result?.id === receipt && result?.url === expectedUrl
    && result?.project_name === stage && result?.environment === 'production'
    && result?.deployment_trigger?.metadata?.branch === 'main' && result?.deployment_trigger?.metadata?.commit_hash === source
    && result?.latest_stage?.name === 'deploy' && result?.latest_stage?.status === 'success', 'Staging receipt did not verify');
  // The Pages project endpoint can omit source on a Direct Upload project.
  // A declared source still must be null; keep every other identity pin exact.
  const directUpload = !!target && (!Object.hasOwn(target, 'source') || target.source === null);
  assert.ok(project?.success === true && target?.name === stage && directUpload && target?.uses_functions === false
    && target?.production_branch === 'main' && target?.domains?.length === 1 && target.domains[0] === `${stage}.pages.dev`
    && target?.canonical_deployment?.id === receipt, 'Staging project or canonical receipt changed');
  return {receipt, expectedUrl};
}
