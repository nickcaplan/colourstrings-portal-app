import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

const ID=/^[a-z][a-z0-9-]+\/[a-z][a-z0-9-]+$/;
const FILE=/^(?:[a-z0-9-]+\.html|assets\/shots\/current\/[a-z0-9-]+\.webp)$/;
const ANCHOR=/^[a-z0-9-]+$/;
const IMAGE=/^assets\/shots\/current\/([a-z0-9-]+)--(mobile|desktop)-(dark|light)\.webp$/;
const HASH=/^[a-f0-9]{64}$/;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const imgRefs=html=>[...html.matchAll(/<img\b[^>]*\bsrc="(assets\/shots\/current\/[a-z0-9-]+\.webp)"/g)].map(m=>m[1]);
function check(ok, message) { if(!ok) throw new Error(message); }
export function rootReader(root) {
  const base=resolve(root);
  return async name=>{
    const path=resolve(base,name);
    check(path.startsWith(`${base}${sep}`),'Guide path outside checkout');
    return readFile(path);
  };
}

// Inventory evidence is supplied by a Portal browser probe, independent of the guide declarations.
// It records which public feature IDs and tracked exception prerequisites are actually present.
export async function verifyGuideCoverage({inventory,coverage,availability,readGuide,readInApp,proof,sourceDigest}) {
  check(Array.isArray(inventory)&&new Set(inventory).size===inventory.length&&inventory.every(id=>ID.test(id)),'Invalid Portal feature inventory');
  check(coverage?.version===1&&coverage.features&&coverage.exceptions&&coverage.screenshots,'Missing guide contract');
  check(HASH.test(coverage.appSource??'')&&coverage.appSource===sourceDigest,'Portal UI source changed without an exact guide review');
  const live=new Set(inventory), declared=new Map(Object.entries(coverage.features));
  const exceptions=new Map(Object.entries(coverage.exceptions));
  const guidePages=new Map();
  for(const [id,entry] of declared) {
    check(live.has(id)&&!exceptions.has(id),`Unknown or ambiguous guide coverage: ${id}`);
    check(entry?.page&&(/^[a-z0-9-]+\.html$/.test(entry.page)||entry.page==='/explore/admissions/guide/'),`Invalid guide page: ${id}`);
    check(entry.anchor===undefined||ANCHOR.test(entry.anchor),`Invalid guide anchor: ${id}`);
    const inApp=entry.page.startsWith('/');
    if(!guidePages.has(entry.page)) guidePages.set(entry.page,String(await (inApp?readInApp:readGuide)(entry.page)));
    const html=guidePages.get(entry.page);
    if(entry.anchor) check(html.includes(`id="${entry.anchor}"`),`Guide anchor missing: ${id} (${entry.page}#${entry.anchor})`);
    check(typeof entry.text==='string'&&entry.text.trim().length>3&&html.includes(entry.text),`Guide content missing: ${id}`);
  }
  for(const [id,ex] of exceptions) {
    check(ID.test(id)&&typeof ex?.reason==='string'&&ex.reason.trim().length>=24&&typeof ex?.check==='string',`Unreasoned guide exception: ${id}`);
    check(!live.has(id)&&availability[ex.check]===false,`Guide exception no longer holds or has no evidence: ${id}`);
  }
  for(const id of live) check(declared.has(id),`Shipped feature missing from the guide: ${id}`);
  const allFiles=Object.keys(proof.files);
  const appShots=new Set();
  for(let i=0;i<allFiles.length;i+=8) await Promise.all(allFiles.slice(i,i+8).map(async file=>{
    check(FILE.test(file)&&HASH.test(proof.files[file]),`Bad file in guide proof: ${file}`);
    const bytes=await readGuide(file);
    check(sha(bytes)===proof.files[file],`Published guide differs from the checked pair: ${file}`);
    if(file.endsWith('.html')) for(const path of imgRefs(String(bytes))) appShots.add(path);
  }));
  for(const file of guidePages.keys()) if(!file.startsWith('/')) check(allFiles.includes(file),`Coverage page is not pinned: ${file}`);
  const declaredPaths=new Set();
  for(const [stem,shot] of Object.entries(coverage.screenshots)) {
    check(shot?.feature&&live.has(shot.feature),`Screenshot subject is not a shipped feature: ${stem}`);
    check(HASH.test(shot.surface??'')&&shot.surface===proof.surfaces[shot.feature],`Screenshot needs current Portal evidence: ${stem}`);
    for(const layout of ['mobile','desktop']) for(const theme of ['light','dark']) {
      const path=`assets/shots/current/${stem}--${layout}-${theme}.webp`;
      check(IMAGE.test(path)&&appShots.has(path)&&allFiles.includes(path),`Screenshot variant not pinned and shown: ${path}`);
      declaredPaths.add(path);
    }
  }
  for(const path of appShots) check(declaredPaths.has(path),`Guide screenshot has no freshness check: ${path}`);
  return {features:live.size,exceptions:exceptions.size,screenshots:declaredPaths.size};
}
