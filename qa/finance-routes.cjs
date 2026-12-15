const {chromium}=require('playwright');const a=require('node:assert/strict');const fs=require('fs');const path=require('path');
const stage='https://colourstrings-portal-staging.pages.dev';const live=process.argv.includes('--live');const dist=path.resolve('deploy');const mime={'.html':'text/html','.css':'text/css','.js':'application/javascript','.json':'application/json','.svg':'image/svg+xml','.jpg':'image/jpeg'};
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});try{for(const width of [320,390,1440]){const c=await b.newContext({viewport:{width,height:900},colorScheme:'light',serviceWorkers:'block'});const p=await c.newPage();p.setDefaultTimeout(6000);const errors=[],blocked=[];p.on('pageerror',e=>errors.push(e.message));await c.route('**/*',r=>{const q=r.request(),u=new URL(q.url());if(u.origin!==stage||q.method()!=='GET'){blocked.push(u.origin);return r.abort();}if(live)return r.continue();let pn=u.pathname;
if(/^\/explore\/finance\/(balances|exceptions|reminders|deposits|extras|staff|bursary)\/?$/.test(pn))pn='/explore/finance/index.html';
let f=path.resolve(dist,'.'+(pn.endsWith('/')?pn+'index.html':pn));if(!f.startsWith(dist+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404});return r.fulfill({body:fs.readFileSync(f),contentType:mime[path.extname(f)]||'application/octet-stream'});});
// Default page is Family balances
await p.goto(stage+'/explore/finance/');await p.locator('#pr-ar-heading').waitFor();
// Tab switch changes the URL
if(width<700){await p.locator('[data-nav=sections]').click();await p.locator('dialog [data-act=finance-section][data-tab=reminders]').click();}else{await p.locator('.section-nav [data-act=finance-section][data-tab=reminders]').first().click();}await p.locator('#pr-reminder').waitFor();
a.equal(new URL(p.url()).pathname,'/explore/finance/reminders/','tab switch updates URL');
// Back returns to balances
await p.goBack();await p.locator('#pr-ar-heading').waitFor();a.equal(new URL(p.url()).pathname,'/explore/finance/','back returns to balances');
// Forward returns to reminders
await p.goForward();await p.locator('#pr-reminder').waitFor();a.equal(new URL(p.url()).pathname,'/explore/finance/reminders/');
// Deep link loads the section directly and survives reload
await p.goto(stage+'/explore/finance/deposits/');await p.locator('#pr-dep-heading').waitFor();
await p.reload();await p.locator('#pr-dep-heading').waitFor();a.equal(new URL(p.url()).pathname,'/explore/finance/deposits/','deep link survives reload');
// Messages overlay closes with Back without leaving the section
await p.getByRole('button',{name:/Messages/}).click();await p.locator('#finance-inbox').waitFor();
await p.goBack();a.equal(await p.locator('#finance-inbox').count(),0,'back closes messages');a.equal(new URL(p.url()).pathname,'/explore/finance/deposits/');
await p.locator('#pr-dep-heading').waitFor();
a.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
a.deepEqual(errors,[]);a.deepEqual(blocked,[]);await c.close();console.log(`PASS ${width}px finance section URLs, back/forward, deep links`);}}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
