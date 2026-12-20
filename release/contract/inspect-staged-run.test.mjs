import test from 'node:test';
import assert from 'node:assert/strict';
import {REPO,inspectGithub,inspectStagingProof,inspectStagingPages} from './inspect-staged-run.mjs';
const source='1'.repeat(40), runId='42', repo={full_name:REPO};
const files=['ci.yml','parity.yml','release-candidate.yml'];
const run={id:42,repository:repo,head_repository:repo,workflow_id:19,path:'.github/workflows/publish-staging.yml',head_branch:'main',head_sha:source,run_attempt:1,status:'completed',conclusion:'success',event:'workflow_run'};
const receipt='01234567-0000-0000-0000-000000000000', host='colourstrings-portal-staging.pages.dev';
const goodProof={format:3,contract:'shared-portal-prelaunch-v1',manifest:'f'.repeat(64),source,archive:'f'.repeat(64),run:runId,receipt,receipt_url:`https://${receipt.slice(0,8)}.${host}`,attempt:1};
function fixture() {
  const data={
    'branches/main':{commit:{sha:source}},
    'actions/workflows/publish-staging.yml':{id:19,path:run.path},
    'actions/runs/42':run,
    'actions/workflows/publish-staging.yml/runs?branch=main&per_page=1':{workflow_runs:[run]},
    'actions/runs/42/attempts/1':run,
    [`commits/${source}/pulls?per_page=100`]:[{merged_at:'fixture',base:{repo,ref:'main'},merge_commit_sha:source}],
    'actions/runs/42/artifacts?per_page=100':{total_count:2,artifacts:['checked-portal-release','staging-proof'].map((name,i)=>({name,id:101+i,expired:false,size_in_bytes:200,workflow_run:{id:42,head_sha:source,head_branch:'main'},digest:`sha256:${'a'.repeat(64)}`}))},
  };
  files.forEach((file,i)=>{
    data[`actions/workflows/${file}`]={id:30+i,path:`.github/workflows/${file}`};
    data[`actions/workflows/${file}/runs?branch=main&event=push&head_sha=${source}&per_page=100`]={total_count:1,workflow_runs:[{...run,id:40+i,workflow_id:30+i,event:'push'}]};
  });
  return structuredClone(data);
}
const gh = data => async path => {assert.ok(path.startsWith(`repos/${REPO}/`)); const key=path.slice(`repos/${REPO}/`.length);assert.ok(Object.hasOwn(data,key));return data[key];};
const select = data => inspectGithub(gh(data),{source,runId});
test('exact named artifacts and proof pass without write or rebuild',async()=>{
  const facts=await select(fixture());
  assert.equal(facts.selected['checked-portal-release'].id,'101');
  assert.deepEqual(inspectStagingProof(goodProof,facts),goodProof);
  const {format,contract,manifest,...legacy}=goodProof;
  assert.throws(()=>inspectStagingProof({...legacy,format:2,contract},facts));
  assert.throws(()=>inspectStagingProof(legacy,facts));
  assert.deepEqual(inspectStagingProof(legacy,facts,{legacyAudit:true}),legacy);
  assert.throws(()=>inspectStagingProof({...goodProof,contract:'shared-portal-staff-v1'},facts));
  assert.throws(()=>inspectStagingProof({...goodProof,receipt_url:`https://aaaaaaaa.${host}`},facts));
  assert.throws(()=>inspectStagingProof({...goodProof,run:'43'},facts));
});
for(const [name,change] of Object.entries({
  mainAdvanced:d=>{d['branches/main'].commit.sha='old';}, foreign:d=>{d['actions/runs/42']={...run,head_repository:{full_name:'someone/fork'}};},
  rerun:d=>{d['actions/runs/42']={...run,run_attempt:2};}, failed:d=>{d['actions/runs/42/attempts/1']={...run,conclusion:'cancelled'};},
  newerRun:d=>{d['actions/workflows/publish-staging.yml/runs?branch=main&per_page=1'].workflow_runs=[{id:43}];},
  missingPr:d=>{d[`commits/${source}/pulls?per_page=100`]=[];}, wrongStagingWorkflow:d=>{d['actions/workflows/publish-staging.yml'].id=1;},
  staleCheck:d=>{d[`actions/workflows/ci.yml/runs?branch=main&event=push&head_sha=${source}&per_page=100`].workflow_runs[0].run_attempt=2;},
  artifactFromOtherRun:d=>{d['actions/runs/42/artifacts?per_page=100'].artifacts[1].workflow_run.id=999;},
  expired:d=>{d['actions/runs/42/artifacts?per_page=100'].artifacts[0].expired=true;},
  incomplete:d=>{d['actions/runs/42/artifacts?per_page=100'].total_count=500;},
  duplicate:d=>{const a=d['actions/runs/42/artifacts?per_page=100'];a.total_count=3;a.artifacts.push(a.artifacts[0]);},
})) test(`provider GitHub facts reject ${name}`,async()=>{const data=fixture();change(data);await assert.rejects(select(data));});
const deployment={id:receipt,url:goodProof.receipt_url,project_name:'colourstrings-portal-staging',environment:'production',deployment_trigger:{metadata:{branch:'main',commit_hash:source}},latest_stage:{name:'deploy',status:'success'}};
const project={name:'colourstrings-portal-staging',source:null,uses_functions:false,production_branch:'main',domains:[host],canonical_deployment:{id:receipt}};
for (const [name,change,valid] of [
  ['valid explicit null',()=>{},true],
  ['Cloudflare omits Direct Upload source',p=>{delete p.source;},true],
  ['connected Git source',p=>{p.source={type:'github'};},false],
  ['unexpected non-null source type',p=>{p.source=false;},false],
  ['undefined explicitly present is not provider JSON',p=>{p.source=undefined;},false],
  ['Functions field omitted',p=>{delete p.uses_functions;},false],
  ['canonical changed',p=>{p.canonical_deployment.id='other';},false],
  ['unapproved domain',p=>{p.domains.push('other.example');},false], ['wrong source',(_p,d)=>{d.deployment_trigger.metadata.commit_hash='other';},false],
  ['deploy failed',(_p,d)=>{d.latest_stage.status='failure';},false]
]) test(`provider Staging receipt: ${name}`,async()=>{
  const p=structuredClone(project),d=structuredClone(deployment);change(p,d);
  const promise=inspectStagingPages(async path=>{assert.match(path,/^accounts\/49cac4875a4b364c85583039cb3a438f\/pages\/projects\/colourstrings-portal-staging(?:\/deployments\/[a-f0-9-]+)?$/);
    return {success:true,result:path.includes('/deployments/')?d:p};},goodProof);
  if(valid)assert.equal((await promise).receipt,receipt);else await assert.rejects(promise);
});
