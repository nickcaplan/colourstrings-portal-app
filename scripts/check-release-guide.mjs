import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const manifest = JSON.parse(await readFile(new URL('../release/guide.json', import.meta.url), 'utf8'));
assert.match(manifest.revision, /^[a-f0-9]{40}$/);
assert.ok(Object.hasOwn(manifest.files, 'office-finance.html'));
assert.ok(Object.keys(manifest.files).length >= 2);
const guide = 'https://nickcaplan.github.io/colourstrings-portal-guide/';
if (manifest.coverage) {
  assert.match(manifest.coverage, /^[a-f0-9]{64}$/);
  const response = await fetch(new URL('guide-coverage.json', guide), {redirect:'error',signal:AbortSignal.timeout(12000)});
  assert.ok(response.ok, `Guide coverage contract returned ${response.status}`);
  assert.equal(createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex'),manifest.coverage,'Canonical guide coverage contract differs from the approved pair');
}
for (const [path, digest] of Object.entries(manifest.files)) {
  assert.match(path, /^(?:[a-z0-9-]+\.html|assets\/shots\/current\/[a-z0-9-]+\.webp)$/);
  assert.match(digest, /^[a-f0-9]{64}$/);
  const res = await fetch(new URL(path, guide), { redirect:'error', signal:AbortSignal.timeout(12000) });
  assert.ok(res.ok, `Guide returned ${res.status} for ${path}`);
  const actual = createHash('sha256').update(Buffer.from(await res.arrayBuffer())).digest('hex');
  assert.equal(actual, digest, `Canonical guide file differs from the approved pair: ${path}`);
}
console.log(`Guide ${manifest.revision} verified against ${Object.keys(manifest.files).length} canonical file hashes`);
