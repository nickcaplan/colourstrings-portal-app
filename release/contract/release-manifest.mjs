import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {assertSource, PRELAUNCH_CLASS} from './artifact-class.mjs';

export const manifestPath = 'explore/release-manifest.json';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function render(root, source) {
  assertSource(source);
  const files=[]; let bytes=0;
  const walk = prefix => {
    assert.ok(lstatSync(join(root,prefix)).isDirectory(), 'Release directory must be a real directory');
    for (const name of readdirSync(join(root,prefix)).sort()) {
      assert.match(name,/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/,'Unexpected release path');
      const path=prefix ? `${prefix}/${name}` : name;
      const stat=lstatSync(join(root,path));
      if (stat.isDirectory()) {walk(path);continue;}
      assert.ok(stat.isFile() && stat.nlink === 1 && stat.size <= 10_000_000,'Unexpected release entry');
      if (path === manifestPath) continue; // The proof commits to these bytes separately.
      bytes+=stat.size;
      assert.ok(files.length < 999 && bytes <= 40_000_000,'Oversized release');
      files.push({path,size:stat.size,sha256:sha(readFileSync(join(root,path)))});
    }
  };
  walk('');
  files.sort((a,b)=>a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  assert.ok(files.length>0);
  return Buffer.from(`${JSON.stringify({format:1,contract:PRELAUNCH_CLASS,source,files})}\n`);
}
export function writeReleaseManifest(root, source) {
  const manifest=render(root,source);
  writeFileSync(join(root,manifestPath),manifest,{flag:'wx'});
  return sha(manifest);
}
export function verifyReleaseManifest(root, source, expectedDigest) {
  assert.ok(expectedDigest === undefined || (typeof expectedDigest === 'string' && /^[a-f0-9]{64}$/.test(expectedDigest)), 'Invalid manifest digest');
  const rendered=render(root,source);
  const saved=readFileSync(join(root,manifestPath));
  const digest=sha(saved);
  assert.ok(expectedDigest === undefined || digest === expectedDigest,'Manifest digest does not match Staging proof');
  assert.ok(saved.equals(rendered),'Release file paths, sizes or hashes do not match the manifest');
  return digest;
}
