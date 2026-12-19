import assert from 'node:assert/strict';
import {productionHost,stagingHost} from '../release/contract/portal-proof-origins.mjs';

for (const path of ['/explore/','/guide/','/guide/office-finance?portal-release-check=1']) {
  const url = `https://${productionHost}${path}`;
  const response = await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(6000)});
  assert.equal(response.status,302,`Expected the unchanged prelaunch redirect at ${path}`);
  assert.equal(response.headers.get('location'),`https://${stagingHost}${path}`,`Unexpected prelaunch redirect target at ${path}`);
  await response.body?.cancel();
}
console.log('Friendly Portal paths still redirect to isolated Staging. These are not Production byte checks.');
