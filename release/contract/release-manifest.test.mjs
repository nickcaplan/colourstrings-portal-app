import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync,symlinkSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {writeReleaseManifest,verifyReleaseManifest,manifestPath} from './release-manifest.mjs';
const source='a'.repeat(40);
const fixture = cb => {
  const root=mkdtempSync(join(tmpdir(),'portal-manifest-'));
  try {
    mkdirSync(join(root,'explore')); writeFileSync(join(root,'explore/index.html'),'example'); writeFileSync(join(root,'_headers'),'headers');
    cb(root,writeReleaseManifest(root,source));
  } finally {rmSync(root,{force:true,recursive:true});}
};
test('canonical manifest files, hashes, digest and source are checked',()=>fixture((root,hash)=>{
  assert.equal(verifyReleaseManifest(root,source,hash),hash);
  assert.deepEqual(JSON.parse(readFileSync(join(root,manifestPath))).files.map(x=>x.path),['_headers','explore/index.html']);
  assert.throws(()=>verifyReleaseManifest(root,'b'.repeat(40),hash));
  assert.throws(()=>verifyReleaseManifest(root,source,'b'.repeat(64)));
  assert.throws(()=>writeReleaseManifest(root,source));
}));
for(const [name,change] of Object.entries({
  content:r=>writeFileSync(join(r,'explore/index.html'),'EXAMPLE'),
  extra:r=>writeFileSync(join(r,'extra.js'),'added'),
  missing:r=>rmSync(join(r,'_headers')),
  spoof:r=>writeFileSync(join(r,manifestPath),'{}'),
  link:r=>symlinkSync('index.html',join(r,'explore/alias.html')),
}))test(`manifest rejects ${name}`,()=>fixture((root,hash)=>{change(root);assert.throws(()=>verifyReleaseManifest(root,source,hash));}));
