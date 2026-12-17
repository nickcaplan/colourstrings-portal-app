import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash, generateKeyPairSync, sign} from 'node:crypto';
import {readDeploymentBinding, verifyPromotion} from './verified-release.mjs';

const source = '1'.repeat(40), nowMs = 1_800_000_000_000;
const archiveBytes = Buffer.from('one fictional sealed test payload');
const archive = createHash('sha256').update(archiveBytes).digest('hex');
const stages = ['staging', 'production'];
const keys = Object.fromEntries(stages.map(stage => [stage, generateKeyPairSync('ed25519')]));
const catalog = Object.fromEntries(stages.map(stage => [stage, {
  site:`https://${stage}.portal.invalid`, auth:`https://${stage}-auth.invalid`, data:`https://${stage}-data.invalid`, project:`fictional-${stage}`,
  verifierPem: keys[stage].publicKey.export({type:'spki',format:'pem'})
}]));
function binding(environment, changes={}, signer=environment) {
  const {verifierPem, ...entry} = catalog[environment];
  const payload = Buffer.from(JSON.stringify({format:1, environment, source, archive, ...entry, notBefore:nowMs-1000, notAfter:nowMs+1000, ...changes}));
  return {payload, signature:sign(null, payload, keys[signer].privateKey), trust:catalog, environment, source, archive, nowMs};
}
for (const stage of stages) test(`same source and archive bind to ${stage} only`, () => assert.equal(readDeploymentBinding(binding(stage)).environment,stage));
for (const [name, args] of Object.entries({
  missing:{...binding('staging'),payload:undefined}, unsigned:{...binding('staging'),signature:undefined},
  changed:{...binding('staging'), payload:Buffer.from('{}')}, crossedKey:binding('staging',{},'production'),
  crossedSite:binding('staging',{site:catalog.production.site}), crossedAuth:binding('staging',{auth:catalog.production.auth}),
  crossedData:binding('production',{data:catalog.staging.data}), crossedProject:binding('production',{project:catalog.staging.project}),
  crossedEnvironment:binding('staging',{environment:'production'}), wrongArchive:binding('production',{archive:'0'.repeat(64)}),
  wrongSource:binding('production',{source:'0'.repeat(40)}), expired:binding('production',{notAfter:nowMs}), future:binding('staging',{notBefore:nowMs+1}),
  extended:binding('staging',{notAfter:nowMs+100_000_000}), extra:binding('staging',{publishableKey:'fixture'}),
  duplicateBinding:{...binding('staging'),trust:{...catalog,production:catalog.staging}}, emptyCatalog:{...binding('staging'),trust:{}},
  duplicateKey:{...binding('staging'),trust:{...catalog,production:{...catalog.production,verifierPem:catalog.staging.verifierPem}}}
})) test(`binding rejects ${name}`, () => assert.throws(() => readDeploymentBinding(args)));

const repo = 'nickcaplan/colourstrings-portal-app';
const proof = {format:3, contract:'shared-portal-staff-v1',source, archive,manifest:'d'.repeat(64), run:'101', receipt:'01234567-1234-1234-1234-0123456789ab', receipt_url:'https://01234567.colourstrings-portal-staging.pages.dev', attempt:1};
const fixture = () => ({archiveBytes, proof:{...proof}, source, github:{currentMain:source, approvedMerge:source, incidentOpen:false,
  run:{repo, workflow:'publish-staging.yml',branch:'main',source,id:'101',attempt:1,status:'completed',conclusion:'success'},
  checks:['ci.yml','parity.yml','release-candidate.yml'].map(workflow=>({workflow,repo,branch:'main',source,event:'push',status:'completed',conclusion:'success'})),
  artifact:{id:'202',run:'101',name:'checked-portal-release',expired:false,archive}},
  staging:{project:'colourstrings-portal-staging',id:proof.receipt,canonicalId:proof.receipt,url:proof.receipt_url,archive,manifest:proof.manifest,status:'success',hostedChecks:'pass',independentQa:'pass'},
  approvals:{cutover:true,productionBindingVerified:true,rollbackVerified:true,staffAdmissionsVerified:true,guidePairVerified:true,source,archive}});
test('valid mock receipts make the exact archive eligible; no upload occurs', () => assert.deepEqual(verifyPromotion(fixture()), {source,archive,stagingRun:'101',stagingReceipt:proof.receipt}));
for (const [name, change] of Object.entries({
  manifestMismatch:f=>{f.staging.manifest='e'.repeat(64);}, missingManifest:f=>{delete f.proof.manifest;},
  legacyFormat: f=>{delete f.proof.format;delete f.proof.contract;}, prelaunch: f=>{f.proof.contract='shared-portal-prelaunch-v1';},
  noStaffAdapter: f=>{delete f.approvals.staffAdmissionsVerified;},
  rebuilt: f=>{f.archiveBytes=Buffer.from('different bytes');}, otherSource:f=>{f.source='0'.repeat(40);},
  movedMain:f=>{f.github.currentMain='0'.repeat(40);}, priorIncident:f=>{f.github.incidentOpen=true;}, rerun:f=>{f.github.run.attempt=2;},
  failedRun:f=>{f.github.run.conclusion='failure';}, cancelled:f=>{f.github.run.conclusion='cancelled';},
  missingCheck:f=>{f.github.checks.pop();}, wrongCheck:f=>{f.github.checks[0].source='0'.repeat(40);},
  duplicateCheck:f=>{f.github.checks.push(f.github.checks[0]);}, forgedOrigin:f=>{f.proof.receipt_url+='@lookalike.invalid';},
  movedStaging:f=>{f.staging.canonicalId='changed';}, wrongProject:f=>{f.staging.project='colourstrings-portal';},
  expiredArtifact:f=>{f.github.artifact.expired=true;}, crossedArtifact:f=>{f.github.artifact.run='999';},
  noReceiptQa:f=>{delete f.staging.independentQa;}, noCutover:f=>{delete f.approvals.cutover;},
  noBinding:f=>{delete f.approvals.productionBindingVerified;}, noRollback:f=>{delete f.approvals.rollbackVerified;},
  noGuide:f=>{delete f.approvals.guidePairVerified;}
})) test(`promotion blocks ${name}`, () => {const f=fixture(); change(f); assert.throws(() => verifyPromotion(f));});
