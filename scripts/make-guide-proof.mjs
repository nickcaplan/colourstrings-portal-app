import path from 'node:path';
import { readdir, readFile, lstat, realpath } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

export const guideRoot=fileURLToPath(new URL('../guide/',import.meta.url));
export const guideFile=/^(?:[a-z0-9-]+\.html|assets\/[a-z0-9-]+\.(?:css|js|jpg|png)|assets\/shots\/(?:current\/)?[a-z0-9-]+\.(?:webp|png))$/;
export const hashGuideBytes=bytes=>createHash('sha256').update(bytes).digest('hex');
export async function guideProof(root=guideRoot) {
  root=await realpath(root);
  const pages=(await readdir(root)).filter(name=>/^[a-z0-9-]+\.html$/.test(name)).sort();
  const names=new Set(pages), files={};
  assert.ok(names.has('index.html')&&names.has('getting-started.html')&&names.has('office-finance.html'));
  for (const file of pages) {
    const html=await readFile(path.join(root,file),'utf8');
    for (const m of html.matchAll(/\b(?:src|href)=["'](assets\/[^"'#?]+)(?:[?#][^"']*)?["']/g)) names.add(m[1]);
  }
  for (const file of [...names].sort()) {
    assert.match(file,guideFile);
    const target=path.join(root,file);
    assert.ok((await lstat(target)).isFile() && await realpath(target)===target,`Non-file Guide member: ${file}`);
    files[file]=hashGuideBytes(await readFile(target));
  }
  const coverage=hashGuideBytes(await readFile(path.join(root,'guide-coverage.json')));
  return {format:2,coverage,files};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url) console.log(JSON.stringify(await guideProof(),null,2));
