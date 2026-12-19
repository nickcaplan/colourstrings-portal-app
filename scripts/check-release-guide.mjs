import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {guideFile,hashGuideBytes} from './make-guide-proof.mjs';

const [, , bundle='deploy', mode='--bundled', origin='https://colourstrings-portal-staging.pages.dev/']=process.argv;
assert.ok(mode==='--bundled'||mode==='--hosted');
const portal=new URL(origin);
assert.ok(portal.protocol==='https:' && ['colourstrings-portal-staging.pages.dev','colourstrings-portal.pages.dev'].includes(portal.hostname) && !portal.username && !portal.password && !portal.port && portal.pathname==='/' && !portal.search && !portal.hash,'Unrecognised Guide origin');
export const manifest=JSON.parse(await readFile(new URL('../release/guide.json',import.meta.url),'utf8'));
assert.equal(manifest.format,2);
assert.ok(Object.hasOwn(manifest.files,'index.html')&&Object.hasOwn(manifest.files,'office-finance.html'));
const files={...manifest.files,'guide-coverage.json':manifest.coverage};
const root=path.resolve(bundle,'guide');
const readGuide=async file=>{
  assert.ok(Object.hasOwn(files,file) && (guideFile.test(file)||file==='guide-coverage.json'),`Unknown Guide file: ${file}`);
  if(mode==='--bundled')return readFile(path.join(root,file));
  // Pages serves static html by extensionless URLs. The landing is /guide/.
  const published=file==='index.html'?'':file.replace(/\.html$/,'');
  const url=new URL(`/guide/${published}`,portal);
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(12000)});
  assert.ok(response.ok,`Guide HTTP ${response.status}: ${file}`);
  return Buffer.from(await response.arrayBuffer());
};
const reads=new Map();
export const guideReader=file=>{
  if(!reads.has(file))reads.set(file,readGuide(file));
  return reads.get(file);
};
export async function verifyGuideFiles(){
  if(mode==='--bundled'){
    const entries=await readdir(root,{recursive:true,withFileTypes:true});
    const present=entries.filter(item=>!item.isDirectory()).map(item=>{
      assert.ok(item.isFile(),'Non-file Guide artifact entry');
      return path.relative(root,path.join(item.parentPath,item.name));
    });
    assert.deepEqual(present.sort(),Object.keys(files).sort(),'Unexpected or missing Guide files in the Portal artifact');
  }
  const names=Object.keys(files);
  for(let i=0;i<names.length;i+=8)await Promise.all(names.slice(i,i+8).map(async file=>{
    assert.match(files[file],/^[a-f0-9]{64}$/);
    assert.equal(hashGuideBytes(await guideReader(file)),files[file],`Guide does not match release proof: ${file}`);
  }));
  console.log(`Same-origin Guide: ${names.length} verified release files (${mode.slice(2)})`);
}
if(path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await verifyGuideFiles();
