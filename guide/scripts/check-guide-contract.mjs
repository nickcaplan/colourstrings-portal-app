import fs from 'node:fs';
import assert from 'node:assert/strict';
const coverage=JSON.parse(fs.readFileSync('guide-coverage.json','utf8'));
assert.equal(coverage.version,1);
assert.match(coverage.appSource,/^[a-f0-9]{64}$/,'The paired Portal source digest is required');
for(const [id,item] of Object.entries(coverage.features)){
  if(item.page==='/explore/admissions/guide/')continue; // The Portal gate renders its own guide from the candidate.
  assert.match(item.page,/^[a-z0-9-]+\.html$/);
  const body=fs.readFileSync(item.page,'utf8');
  assert.ok(body.includes(item.text),`Missing feature text: ${id}`);
  if(item.anchor)assert.ok(body.includes(`id="${item.anchor}"`),`Missing page section: ${id}`);
}
const images=new Set();
for(const page of fs.readdirSync('.').filter(name=>name.endsWith('.html'))){
  const html=fs.readFileSync(page,'utf8');
  for(const match of html.matchAll(/<img\b[^>]*\bsrc="(assets\/shots\/current\/[a-z0-9-]+\.webp)"/g))images.add(match[1]);
}
for(const [stem,item] of Object.entries(coverage.screenshots)){
  assert.ok(Object.hasOwn(coverage.features,item.feature),`Unknown screenshot feature: ${stem}`);
  assert.match(item.surface,/^[a-f0-9]{64}$/,`Missing freshness evidence: ${stem}`);
  for(const layout of ['desktop','mobile'])for(const theme of ['light','dark']){
    const image=`assets/shots/current/${stem}--${layout}-${theme}.webp`;
    assert.ok(fs.existsSync(image)&&images.delete(image),`Missing screenshot variant in guide: ${image}`);
  }
}
assert.deepEqual([...images],[],'Guide images must be matched by the Portal release gate');
for(const [id,item] of Object.entries(coverage.exceptions)){
  assert.ok(!Object.hasOwn(coverage.features,id),`Exception also declared covered: ${id}`);
  assert.ok(item.reason?.trim().length>=24&&item.check?.trim(),`Exception needs a reason and a Portal check: ${id}`);
}
console.log('Guide pages, feature anchors, screenshot variants and named exceptions matched');
