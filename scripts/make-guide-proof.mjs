import path from 'node:path';
import { readdir,readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const [directory,revision]=process.argv.slice(2);
assert.ok(directory,'Pass the exact reviewed guide checkout');
assert.match(revision??'',/^[a-f0-9]{40}$/,'Pass the exact reviewed guide git SHA');
const root=path.resolve(directory),hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const pages=(await readdir(root)).filter(name=>/^[a-z0-9-]+\.html$/.test(name)).sort();
const captured=new Set(),files={};
for(const file of pages){
  const bytes=await readFile(path.join(root,file));files[file]=hash(bytes);
  for(const m of String(bytes).matchAll(/<img\b[^>]*\bsrc="(assets\/shots\/current\/[a-z0-9-]+\.webp)"/g))captured.add(m[1]);
}
for(const file of [...captured].sort())files[file]=hash(await readFile(path.join(root,file)));
const coverage=hash(await readFile(path.join(root,'guide-coverage.json')));
console.log(JSON.stringify({revision,coverage,files},null,2));
