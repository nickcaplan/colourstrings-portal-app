import path from 'node:path';
import { cp, mkdir, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import {guideProof,guideRoot} from './make-guide-proof.mjs';
const proof=JSON.parse(await readFile(new URL('../release/guide.json',import.meta.url),'utf8'));
assert.deepEqual(await guideProof(),proof,'Refresh the exact co-located Guide proof after changes');
const target=path.resolve('deploy/guide');
for(const file of ['guide-coverage.json',...Object.keys(proof.files)]){
  await mkdir(path.dirname(path.join(target,file)),{recursive:true});
  await cp(path.join(guideRoot,file),path.join(target,file),{errorOnExist:true,force:false});
}
console.log(`Bundled ${Object.keys(proof.files).length} checked Guide pages and assets`);
