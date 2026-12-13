const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const dir = path.resolve(process.argv[2] || 'deploy');
const prod = 'https://colourstrings-portal.pages.dev';
const stage = 'https://staging.colourstrings-portal.pages.dev';
const marker = JSON.parse(fs.readFileSync(path.join(dir,'explore/guest-config.json'),'utf8'));
assert.deepEqual(marker, {format:1, environment:'preview-release', data:'fictional', backend:false, entry:'guest-only', signIn:false});
for (const name of ['portal-runtime.json','staff','parents']) assert.ok(!fs.existsSync(path.join(dir,name)), `${name} must be absent`);
const mime = { '.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.jpg':'image/jpeg','.svg':'image/svg+xml' };
(async()=>{const browser=await chromium.launch();try{
  const entry='/explore/guest-config.json', runtime='/portal-runtime.json';
  const valid = [prod,stage].map(origin=>({origin,allow:true}));
  const invalid = [
    {origin:'https://foreign.invalid'}, {origin:'https://staging.colourstrings-portal.pages.dev.lookalike.invalid'},
    {origin:'http://colourstrings-portal.pages.dev'}, {origin:'http://localhost:8712'},
    ...[prod,stage].flatMap(origin=>[
      {origin,override:{[entry]:{status:404}}},
      ...[{environment:'staging'},{data:'school'},{backend:true},{signIn:true},{entry:'sign-in'}].map(delta=>({origin,override:{[entry]:{status:200,contentType:'application/json',body:JSON.stringify({...marker,...delta})}}})),
      {origin,override:{[runtime]:{status:200,contentType:'application/json',body:'{}'}}},
      {origin,override:{[runtime]:{status:500}}},
    ])
  ];
  for (const {origin,allow,override={}} of [...valid,...invalid]) {
    const context=await browser.newContext({serviceWorkers:'block'});
    await context.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin||route.request().method()!=='GET') return route.abort();
      if (override[url.pathname]) return route.fulfill(override[url.pathname]);
      const file=path.resolve(dir,'.'+(url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname));
      if (!file.startsWith(dir+path.sep) || !fs.existsSync(file)) return route.fulfill({status:404});
      return route.fulfill({body:fs.readFileSync(file),contentType:mime[path.extname(file)]||'application/octet-stream'});
    });
    const page=await context.newPage(); page.setDefaultTimeout(5000);
    await page.goto(origin+'/explore/');
    if (allow) await page.getByRole('navigation',{name:'Choose a role'}).waitFor();
    else {await page.getByRole('alert').filter({hasText:'This view is unavailable.'}).waitFor();assert.equal(await page.getByRole('navigation',{name:'Choose a role'}).count(),0);}
    await context.close();
  }
  console.log(`PASS exact shared payload: ${valid.length} allowed HTTPS hosts; ${invalid.length} denied host/runtime/marker cases`);
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
