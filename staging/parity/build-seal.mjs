import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstat, readFile, readdir, writeFile} from 'node:fs/promises';
import {join, resolve, relative} from 'node:path';

const [mode, rootArg, manifestArg] = process.argv.slice(2);
assert.ok(mode === 'create' || mode === 'verify');
const root = resolve(rootArg);
const manifest = resolve(manifestArg);
assert.ok(!manifest.startsWith(`${root}/`));
const before = [];
async function walk(dir) {
  assert.ok((await lstat(dir)).isDirectory(), `${relative(root, dir)} must be a real directory`);
  for (const name of (await readdir(dir)).sort()) {
    const file = join(dir, name);
    const path = relative(root, file);
    assert.match(path, /^[a-zA-Z0-9._/-]+$/, `Unsupported name: ${path}`);
    assert.ok(!name.startsWith('.'), `Hidden entry: ${path}`);
    const stat = await lstat(file);
    if (stat.isDirectory()) { await walk(file); continue; }
    assert.ok(stat.isFile() && stat.nlink === 1, `Unsupported entry: ${path}`);
    assert.ok(!/(^|\/)portal-runtime\.json$/.test(path), 'Runtime binding is separate');
    before.push({path, bytes: stat.size, sha256: createHash('sha256').update(await readFile(file)).digest('hex')});
  }
}
await walk(root);
for (const app of ['staff', 'parents']) assert.ok(before.some(({path}) => path === `${app}/index.html`));
const exact = `${JSON.stringify(before, null, 2)}\n`;
if (mode === 'create') await writeFile(manifest, exact, {flag:'wx'});
else assert.equal(createHash('sha256').update(exact).digest('hex'), createHash('sha256').update(await readFile(manifest)).digest('hex'), 'Sealed build differs from verified files');
console.log(`${mode}: ${before.length} files; ${createHash('sha256').update(exact).digest('hex')}`);
