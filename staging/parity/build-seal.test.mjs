import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp, mkdir, rm, symlink, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';

const tool = fileURLToPath(new URL('./build-seal.mjs', import.meta.url));
test('clean copy passes, changed, missing, extra, runtime binding and symlink fail', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'portal-seal-test-'));
  try {
    const root = join(temp, 'build');
    const manifest = join(temp, 'manifest.json');
    const run = mode => spawnSync(process.execPath, [tool, mode, root, manifest], {encoding:'utf8'}).status;
    const staff = join(root, 'staff', 'index.html');
    const parent = join(root, 'parents', 'index.html');
    await mkdir(join(root, 'staff'), {recursive:true});
    await mkdir(join(root, 'parents'), {recursive:true});
    await writeFile(staff, 'staff'); await writeFile(parent, 'parent');
    assert.equal(run('create'), 0); assert.equal(run('verify'), 0);
    await writeFile(staff, 'changed'); assert.equal(run('verify'), 1);
    await writeFile(staff, 'staff'); await rm(parent); assert.equal(run('verify'), 1);
    await writeFile(parent, 'parent'); const extra = join(root, 'extra.js');
    await writeFile(extra, 'extra'); assert.equal(run('verify'), 1); await rm(extra);
    const binding = join(root, 'portal-runtime.json');
    await writeFile(binding, '{}'); assert.equal(run('verify'), 1); await rm(binding);
    await symlink(staff, extra); assert.equal(run('verify'), 1); await rm(extra);
    assert.equal(run('verify'), 0);
  } finally {await rm(temp, {recursive:true,force:true});}
});
