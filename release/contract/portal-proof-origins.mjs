import assert from 'node:assert/strict';

export const stagingHost = 'colourstrings-portal-staging.pages.dev';
export const productionHost = 'colourstrings-portal.pages.dev';

// Production must be checked by its immutable receipt: the friendly host is a redirect.
export function portalProofOrigin(mode, receipt) {
  assert.ok(mode === 'staging' || mode === 'production-receipt', 'Unexpected Portal byte-proof mode');
  const portal = new URL(receipt || (mode === 'staging' ? `https://${stagingHost}/` : ''));
  const host = mode === 'staging' ? stagingHost : productionHost;
  const prefix = portal.hostname.slice(0,8);
  const immutable = /^[a-f0-9]{8}$/.test(prefix) && portal.hostname === `${prefix}.${host}`;
  assert.ok((immutable || (mode === 'staging' && portal.hostname === host))
    && portal.protocol === 'https:' && !portal.username && !portal.password && !portal.port
    && portal.pathname === '/' && !portal.search && !portal.hash, 'Refusing to verify an unrecognised Portal origin');
  return portal;
}
