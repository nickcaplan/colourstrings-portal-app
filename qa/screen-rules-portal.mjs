#!/usr/bin/env node
// Runs the shared screen checks (qa/screen-rules.mjs) against the assembled
// demo artifact in deploy/, which scripts/run-ci-checks.sh has already built
// from the app's own fictional fixture. No network, no real data, no writes.
//
//   node qa/screen-rules-portal.mjs
//   node qa/screen-rules-portal.mjs --routes /staff/,/parents/ --width 390 --width 1440
//
// Exit codes follow screen-rules.mjs: 0 nothing at or above the threshold,
// 1 findings, 2 the run could not happen. A 2 is a finding, never a pass.
//
// The bundled Guide (/guide/) is deliberately out of scope here: it is a
// separate artifact with its own checks, and two of its links point at the
// public demo origin.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { audit } from './screen-rules.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', 'deploy');
const PORT = Number(process.env.PORT || 4319);

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at === -1 ? fallback : args[at + 1];
};
const routes = (option('routes', '/staff/,/parents/')).split(',').map((s) => s.trim()).filter(Boolean);
const widths = [];
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--width') widths.push(Number(args[i + 1]));
}
if (!widths.length) widths.push(390, 1440);
const failOn = option('fail-on', 'error');

if (!fs.existsSync(path.join(root, 'staff', 'index.html'))) {
  console.error(`screen-rules: no assembled artifact at ${root}. Run scripts/assemble-demo.sh first.`);
  process.exit(2);
}

const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2',
};

// Resolve a request path to a regular file inside root, or null. realpath
// resolves symlinks as well as "..", so a link under the artifact that points
// outside it is refused; the boundary is compared against root plus a
// separator, so a sibling whose name starts the same way cannot be reached.
let rootReal;
try {
  rootReal = fs.realpathSync(path.resolve(root));
} catch {
  rootReal = path.resolve(root);
}
const inside = (candidate) => {
  let real;
  try {
    real = fs.realpathSync(candidate);
    if (!fs.statSync(real).isFile()) return null;
  } catch {
    return null;
  }
  if (real !== rootReal && !real.startsWith(rootReal + path.sep)) return null;
  return real;
};
const resolveFile = (candidate) => {
  const direct = inside(candidate);
  if (direct) return direct;
  if (!path.extname(candidate)) {
    const html = inside(`${candidate}.html`);
    if (html) return html;
  }
  try {
    if (fs.statSync(candidate).isDirectory()) return inside(path.join(candidate, 'index.html'));
  } catch { /* not there */ }
  return null;
};

const server = http.createServer((request, response) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
  } catch {
    response.writeHead(400);
    response.end('bad request');
    return;
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  let file = resolveFile(path.join(root, pathname));
  const app = /^\/(staff|parents)\//.exec(pathname);
  if (app && !path.extname(pathname.replace(/\/index\.html$/, '')) && !file) {
    file = inside(path.join(root, app[1], 'index.html'));
  }
  if (!file) {
    response.writeHead(404);
    response.end('not found');
    return;
  }
  response.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(response);
});

await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(PORT, '127.0.0.1', resolve);
});

let result;
try {
  result = await audit({
    base: `http://127.0.0.1:${PORT}`,
    routes,
    widths,
    executable: process.env.SCREEN_RULES_BROWSER_PATH || undefined,
  });
} catch (error) {
  console.error(`screen-rules: the run could not happen: ${error.message}`);
  server.close();
  process.exit(2);
}
server.close();

const threshold = { error: ['error'], advisory: ['error', 'advisory'], never: [] }[failOn];
if (!threshold) {
  console.error(`screen-rules: unknown --fail-on ${failOn}`);
  process.exit(2);
}

console.log(`screen-rules: ${routes.length} route(s) at ${widths.join(' and ')}px, ${result.findings.length} finding(s)`);
for (const finding of result.findings) {
  console.log(`  ${finding.severity === 'error' ? 'FAIL' : 'note'} rule ${finding.rule} ${finding.check} ${finding.route} @${finding.width}: ${finding.message}`);
}
const failing = result.findings.filter((f) => threshold.includes(f.severity));
if (failing.length) {
  console.log(`screen-rules: ${failing.length} finding(s) at or above ${failOn}`);
  process.exit(1);
}
console.log('screen-rules: passed');
