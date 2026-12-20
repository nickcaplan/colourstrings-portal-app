const {chromium}=require('playwright');const a=require('node:assert/strict');const fs=require('fs');const path=require('path');
const stage='https://colourstrings-portal-staging.pages.dev';const live=process.argv.includes('--live');const dist=path.resolve('deploy');const mime={'.html':'text/html','.css':'text/css','.js':'application/javascript','.json':'application/json','.svg':'image/svg+xml','.jpg':'image/jpeg'};
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});try{for(const width of [320,390,1440]){const c=await b.newContext({viewport:{width,height:900},colorScheme:'light',serviceWorkers:'block'});const p=await c.newPage();p.setDefaultTimeout(6000);const errors=[],blocked=[];p.on('pageerror',e=>errors.push(e.message));await c.route('**/*',r=>{const q=r.request(),u=new URL(q.url());if(u.origin!==stage||q.method()!=='GET'){blocked.push(u.origin);return r.abort();}if(live)return r.continue();let f=path.resolve(dist,'.'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname));if(!f.startsWith(dist+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404});return r.fulfill({body:fs.readFileSync(f),contentType:mime[path.extname(f)]||'application/octet-stream'});});
// Branded Home returns to the chooser from Explore roles.
await p.goto(stage+'/explore/finance/');await p.locator('.hd-avatar').waitFor();
const brandedHome=()=>p.getByRole('link',{name:live?/^Colourstrings Music School, (?:Home|go to home)$/:/^Colourstrings Music School, Home$/});
const roleHome=()=>live?brandedHome().or(p.getByRole('button',{name:'Colourstrings Music School, go to home',exact:true})):brandedHome();
const home=roleHome();a.equal(await home.count(),1,'Finance has one branded Home control');
if(!live)a.equal(await home.getAttribute('href'),'/explore/','Finance branded Home has a real Explore link');
await home.click();await p.getByRole('heading',{name:'Explore Colourstrings'}).waitFor();
// Logo goes home from chooser (signed out)
const homeLink=brandedHome();a.equal(await homeLink.count(),1,'chooser logo is a home link');
// Logo goes home from Teacher and Parent role pages
for(const url of ['/explore/staff/?role=teacher','/explore/parents/?role=parent']){await p.goto(stage+url);await p.locator('.hd-avatar').waitFor();const roleLogo=roleHome();a.equal(await roleLogo.count(),1);if(!live)a.equal(await roleLogo.getAttribute('href'),'/explore/');await roleLogo.click();await p.getByRole('heading',{name:'Explore Colourstrings'}).waitFor();}
// Family balances: search field and Show dropdown line up
await p.goto(stage+'/explore/finance/');await p.locator('#pr-ar-query').waitFor();
const qTop=await p.locator('#pr-ar-query').evaluate(x=>x.getBoundingClientRect().top);
const dTop=await p.getByRole('button',{name:'Show: All families',exact:true}).evaluate(x=>x.getBoundingClientRect().top);
const qLab=await p.locator('.pr-balance-filters > label').nth(0).evaluate(x=>x.querySelector('span').getBoundingClientRect().top);
const dLab=await p.locator('.pr-balance-filters > label').nth(1).evaluate(x=>x.querySelector('span').getBoundingClientRect().top);
if(width>=700){a.ok(Math.abs(qTop-dTop)<=2,`controls aligned: input ${qTop} vs dropdown ${dTop}`);a.ok(Math.abs(qLab-dLab)<=2,'labels aligned');}
// CSV preview has no demo disclaimer but keeps the figures note
await p.getByRole('button',{name:'Preview CSV'}).click();
a.equal(await p.getByText(/not connected to school accounts/).count(),0,'disclaimer removed');
await p.locator('#pr-csv-heading').waitFor();a.ok((await p.locator('#pr-ar-export').textContent()).includes('11 December 2026'),'date row kept');
a.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
if(width!==390 && process.env.PORTAL_COSMETIC_SHOTS)await p.screenshot({path:`${process.env.PORTAL_COSMETIC_SHOTS}/${live?'live':'candidate'}-balances-${width}.png`});
a.deepEqual(errors,[]);a.deepEqual(blocked,[]);await c.close();console.log(`PASS ${width}px logo home, filter alignment, CSV copy`);}}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
