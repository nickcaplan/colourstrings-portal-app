import {createHash, createPublicKey, verify} from 'node:crypto';
import {STAFF_CLASS} from './artifact-class.mjs';

const sha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const id = value => typeof value === 'string' && /^[1-9]\d*$/.test(value);
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
const requireCheck = (ok, message) => { if (!ok) throw new Error(message); };
const origin = value => {
  try { const u = new URL(value); return u.protocol === 'https:' && u.origin === value && !u.port; }
  catch { return false; }
};
const bytes = value => Buffer.isBuffer(value) && value.length > 0;
const exactFields = (object, fields) => object !== null && typeof object === 'object' && !Array.isArray(object)
  && Object.keys(object).sort().join(',') === [...fields].sort().join(',');

export function readDeploymentBinding({payload, signature, trust, environment, source, archive, nowMs}) {
  requireCheck(environment === 'staging' || environment === 'production', 'Invalid deployment environment');
  requireCheck(sha(source) && digest(archive) && Number.isSafeInteger(nowMs), 'Invalid release identity');
  // The site receives this trusted catalog out of band, never from the signed payload or browser.
  const stage = trust?.staging, prod = trust?.production;
  for (const entry of [stage, prod]) {
    requireCheck(origin(entry?.site) && origin(entry?.auth) && origin(entry?.data)
      && typeof entry?.project === 'string' && /^[a-z0-9-]{3,80}$/.test(entry.project), 'Deployment catalog is not configured');
  }
  requireCheck(stage.project !== prod.project && stage.site !== prod.site
    && ![stage.auth, stage.data].some(endpoint => [prod.auth, prod.data].includes(endpoint)), 'Deployment catalog is not isolated');
  const local = trust[environment], other = trust[environment === 'staging' ? 'production' : 'staging'];
  const publicKey = createPublicKey(local.verifierPem);
  const otherKey = createPublicKey(other.verifierPem);
  requireCheck(publicKey.asymmetricKeyType === 'ed25519' && otherKey.asymmetricKeyType === 'ed25519'
    && !publicKey.equals(otherKey), 'Deployment key is not isolated');
  requireCheck(bytes(payload) && payload.length <= 4096 && Buffer.isBuffer(signature) && signature.length === 64
    && verify(null, payload, publicKey, signature), 'Missing or invalid deployment signature');
  let binding;
  try { binding = JSON.parse(payload.toString('utf8')); }
  catch { throw new Error('Invalid deployment binding'); }
  const names = ['format','environment','source','archive','site','auth','data','project','notBefore','notAfter'];
  requireCheck(exactFields(binding, names) && binding.format === 1 && JSON.stringify(binding) === payload.toString('utf8'), 'Invalid deployment binding');
  requireCheck(binding.environment === environment && binding.source === source && binding.archive === archive
    && ['site','auth','data','project'].every(key => binding[key] === local[key]), 'Deployment binding does not match approved environment and release');
  requireCheck(Number.isSafeInteger(binding.notBefore) && Number.isSafeInteger(binding.notAfter) && binding.notAfter > binding.notBefore
    && binding.notAfter - binding.notBefore <= 86_400_000 && binding.notBefore <= nowMs && nowMs < binding.notAfter, 'Deployment binding outside valid time window');
  return Object.freeze(binding);
}

// Provider facts must come from the owning APIs with redirects disabled; the saved proof is evidence, not authority.
// This function has no provider client, deploy action, or credentials and cannot enable promotion by itself.
export function verifyPromotion({archiveBytes, proof, source, github, staging, approvals}) {
  requireCheck(bytes(archiveBytes) && sha(source), 'Missing checked archive or source');
  const archive = createHash('sha256').update(archiveBytes).digest('hex');
  requireCheck(exactFields(proof, ['format','contract','source','archive','manifest','run','receipt','receipt_url','attempt']) && proof.format === 3
    && digest(proof.manifest)
    && proof.contract === STAFF_CLASS && proof.source === source
    && proof.archive === archive && proof.attempt === 1 && id(proof.run) && uuid(proof.receipt), 'Archive does not match exact Staging proof');
  requireCheck(typeof proof.receipt_url === 'string' && /^https:\/\/[a-f0-9]{8}\.colourstrings-portal-staging\.pages\.dev\/?$/.test(proof.receipt_url), 'Invalid isolated Staging receipt address');
  const {run, checks, artifact} = github ?? {};
  const repo = 'nickcaplan/colourstrings-portal-app';
  requireCheck(github?.currentMain === source && github?.approvedMerge === source && github?.incidentOpen === false, 'Source is no longer eligible');
  requireCheck(run?.repo === repo && run?.workflow === 'publish-staging.yml' && run?.branch === 'main'
    && run?.source === source && run?.id === proof.run && run?.attempt === 1 && run?.status === 'completed'
    && run?.conclusion === 'success', 'Staging run did not pass on exact main');
  requireCheck(Array.isArray(checks) && ['ci.yml','parity.yml','release-candidate.yml'].every(workflow => {
    const exact = checks.filter(item => item?.workflow === workflow);
    return exact.length === 1 && exact[0].repo === repo && exact[0].branch === 'main' && exact[0].source === source
      && exact[0].event === 'push' && exact[0].status === 'completed' && exact[0].conclusion === 'success';
  }), 'Required exact checks did not pass');
  requireCheck(artifact?.run === run.id && artifact?.name === 'checked-portal-release' && artifact?.expired === false
    && id(artifact.id) && artifact?.archive === archive, 'Artifact provenance does not match the Staging run');
  requireCheck(staging?.project === 'colourstrings-portal-staging' && staging?.id === proof.receipt && staging?.canonicalId === proof.receipt
    && staging?.url === proof.receipt_url && staging?.archive === archive && staging?.manifest === proof.manifest && staging?.status === 'success'
    && staging?.hostedChecks === 'pass' && staging?.independentQa === 'pass', 'Staging receipt is not current and verified');
  requireCheck(approvals?.cutover === true && approvals?.productionBindingVerified === true && approvals?.rollbackVerified === true
    && approvals?.staffAdmissionsVerified === true && approvals?.guidePairVerified === true && approvals?.source === source && approvals?.archive === archive, 'Production readiness and approval are incomplete');
  return Object.freeze({source, archive, stagingRun: proof.run, stagingReceipt: proof.receipt});
}
