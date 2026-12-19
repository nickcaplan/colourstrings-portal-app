import {test} from 'node:test';
import assert from 'node:assert/strict';
import {portalProofOrigin,productionHost,stagingHost} from './portal-proof-origins.mjs';

test('Portal proof accepts canonical Staging and exact receipt hosts in their own roles',()=>{
  assert.equal(portalProofOrigin('staging').host,stagingHost);
  assert.equal(portalProofOrigin('staging',`https://c87ec78c.${stagingHost}`).host,`c87ec78c.${stagingHost}`);
  assert.equal(portalProofOrigin('production-receipt',`https://ae6cd565.${productionHost}`).host,`ae6cd565.${productionHost}`);
});

test('Production proof cannot accidentally use the public alias, Staging or an unrecognised origin',()=>{
  for(const origin of [undefined,`https://${productionHost}`,`https://ae6cd565.${stagingHost}`,
    `https://ae6cd565.${productionHost}.invalid`, `https://a:hello@ae6cd565.${productionHost}`,`http://ae6cd565.${productionHost}`,
    `https://ae6cd565.${productionHost}/guide/`,`https://ae6cd565.${productionHost}/?query=1`]){
    assert.throws(()=>portalProofOrigin('production-receipt',origin));
  }
  assert.throws(()=>portalProofOrigin('not-a-mode'));
  assert.throws(()=>portalProofOrigin('staging',`https://ae6cd565.${productionHost}`));
});
