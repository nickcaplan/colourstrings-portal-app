import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
// The specific old fixture denylist is restricted review material and stays out
// of this repository. For a full local check, keep one literal per line in
// scripts/.staging-fiction-denylist.local (gitignored). Without it, CI runs the
// generic structural checks below.
const denylistUrl = new URL('./.staging-fiction-denylist.local', import.meta.url);
const terms = existsSync(denylistUrl) ? (await readFile(denylistUrl, 'utf8')).split('\n').map(l => l.trim()).filter(Boolean) : [];
const forbidden = terms.length ? new RegExp(terms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i') : null;
if (!forbidden) console.log('NOTE restricted fixture denylist absent locally; running generic checks only');
// The invoice document embeds this exact reviewed byte-for-byte brand logo.
// Check manifests and all other text; encoded logo bytes can coincidentally spell a fixture fingerprint.
const logoData = 'data:image/jpeg;base64,' + (await readFile(new URL('../packages/core/src/logo.jpg', import.meta.url))).toString('base64');
async function scan(path) {
  for (const item of await readdir(path, { withFileTypes: true })) {
    const full = join(path,item.name);
    if (item.isDirectory()) { await scan(full); continue; }
    if (!/\.(js|css|html|svg|json|webmanifest|txt|map)$|\/(?:_headers|_redirects)$/.test(full)) continue;
    const body = (await readFile(full, 'utf8')).replaceAll(logoData, '');
    assert(!forbidden || !forbidden.test(body), `Legacy fixture literal in ${full}`);
    const emails = body.match(/[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) ?? [];
    // The pinned PDF.js worker's compressed mapping tables contain one coincidental email-shaped token.
    // Exact output bytes plus exact token: no exception for other files, versions, or addresses.
    const vendorWorker = process.env.VITE_PORTAL_STAGING_DIRECT_ENTRY === '1' && /\/pdf\.worker\.min-[\w-]+\.js$/.test(full)
      && createHash('sha256').update(body).digest('hex') === '37e0fd471d7253f19fdf7a2bf073ffe4859c363b0e88fc0ab193d84cec2c3185';
    assert(emails.every(a => a.endsWith('@example.test') || (vendorWorker && a === 'jm@kbswfq.pkbgltMlwbaof')), `Non-fixture address in ${full}`);
  }
}
await scan('deploy');
const root = await readFile('deploy/demo-data.js','utf8');
assert(root.trim() === '/* Staging fixtures are compiled by the application. */');
console.log('PASS all deploy text assets and root fixture clean');
