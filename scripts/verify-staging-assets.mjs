import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const root = process.argv[2];
assert.ok(root, 'Pass extracted deploy directory');
const canonical = 'colourstrings-portal-staging.pages.dev';
const portal = new URL(process.env.PORTAL_RECEIPT_URL || `https://${canonical}/`);
assert.ok((portal.hostname === canonical || (/^[a-f0-9]{8}\./.test(portal.hostname) && portal.hostname.slice(9) === canonical))
  && portal.protocol === 'https:' && !portal.username && !portal.password && !portal.port && portal.pathname === '/' && !portal.search && !portal.hash,
  'Refusing to verify an unrecognised origin');
const [notFound, rawHeaders, rawRedirects] = await Promise.all(['404.html','_headers','_redirects'].map(file=>readFile(join(root,file))));
const policy = new Map();
let headers;
for (const line of rawHeaders.toString().trim().split(/\r?\n/)) {
  if (!line.trim() || line.trim().startsWith('#')) continue;
  if (line.startsWith('/')) { headers = new Map(); policy.set(line.trim(),headers); }
  else {
    const header = /^\s+([a-zA-Z-]+):\s*(.+)$/.exec(line);
    assert.ok(header && headers, 'Unknown _headers syntax');
    headers.set(header[1],header[2]);
  }
}
assert.deepEqual([...policy.keys()], ['/*','/guide/*','/explore/*']);
const paths=[];
async function walk(directory='') {
  for(const item of await readdir(join(root,directory), {withFileTypes:true})) {
    const path=join(directory,item.name);
    if(item.isDirectory()) await walk(path);
    else if(/^(?:explore|guide)\//.test(path) || path==='demo-data.js') paths.push(path);
    else assert.ok(['404.html','_headers','_redirects'].includes(path), `Unverified file ${path}`);
  }
}
const get=path=>fetch(new URL(path,portal),{redirect:'manual',signal:AbortSignal.timeout(6000)});
function checkHeaders(res, path) {
  for (const [key,value] of policy.get('/*')) assert.equal(res.headers.get(key),value,`${path}: ${key}`);
  for (const section of ['explore','guide']) if (path.startsWith(`/${section}/`))
    for (const [key,value] of policy.get(`/${section}/*`)) assert.equal(res.headers.get(key),value,`${path}: ${key}`);
}
async function equalsBytes(res, expected, path){ assert.ok(Buffer.from(await res.arrayBuffer()).equals(expected), `Bytes differ at ${path}`); }
await walk();
assert.ok(paths.includes('explore/finance/index.html') && paths.includes('guide/index.html') && paths.includes('guide/guide-coverage.json'));
const checks=paths.map(path=>async()=>{
  const publicPath=`/${path.replace(/\/index\.html$/, '/').replace(/\.html$/, '')}`;
  const res=await get(publicPath);
  assert.equal(res.status,200,publicPath); checkHeaders(res,publicPath);
  await equalsBytes(res,await readFile(join(root,path)),publicPath);
});
for(const path of ['/portal-release-404-check-7cf98','/_headers','/_redirects']) checks.push(async()=>{
  const res=await get(path);assert.equal(res.status,404,path);checkHeaders(res,path);await equalsBytes(res,notFound,path);
});
for(const line of rawRedirects.toString().trim().split(/\r?\n/)) {
  if(!line.trim() || line.trim().startsWith('#')) continue;
  const rule=/^(\/[a-z0-9/*-]*)\s+(\/[a-z0-9/-]*)\s+(200|301|302)$/.exec(line.trim());
  assert.ok(rule, 'Unknown _redirects syntax');
  const [,from,to,code]=rule;
  checks.push(async()=>{
    const probe=from.replace('*','portal-release-route-check');
    const res=await get(probe);assert.equal(res.status,Number(code),probe);checkHeaders(res,probe);
    if(code==='200') await equalsBytes(res,await readFile(join(root,`${to.slice(1)}index.html`)),probe);
    else assert.equal(res.headers.get('location'),to,probe);
  });
}
for(let index=0;index<checks.length;index+=8) await Promise.all(checks.slice(index,index+8).map(check=>check()));
console.log(`Portal matches ${paths.length} served files, 404 bytes, declared headers and routing probes at ${portal}`);
