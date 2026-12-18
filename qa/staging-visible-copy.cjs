// Scan rendered user-facing copy of the exact shared artifact without external access.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {resolve,extname}=require('node:path');
const {chromium}=require('playwright');
const origin='https://colourstrings-portal-staging.pages.dev';
const disk=resolve(process.env.PORTAL_CANDIDATE||'deploy');
const copy=/\b(?:demo|fictional|prototype|simulated|test data|sample data|example data|example staff|save locally|save absence locally|save reply locally|record reminder in this browser)\b/i;
const screens=[
  ['/explore/','Admissions'],
  ...['','register','timetable','notes','messages'].map(p=>[`/explore/staff/${p}?role=teacher`,'.hd-avatar']),
  ...['','registers','activity','people','rooms','notes','messages'].map(p=>[`/explore/staff/${p}?role=office`,'.hd-avatar']),
  ...['','register','timetable','reports','invoices','messages'].map(p=>[`/explore/parents/${p}?role=parent`,'.hd-avatar']),
  ...['','balances','exceptions','reminders','deposits','extras','staff','bursary'].map(p=>[`/explore/finance/${p}`,'.hd-avatar']),
  ['/explore/admissions/','.ad-board'],['/explore/admissions/?application=ADM-101','.ad-detail'],['/explore/admissions/guide/','.ad-guide'],
];
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.jpg':'image/jpeg','.svg':'image/svg+xml'};
function fileFor(path){
  if(/^\/explore\/staff\/(?!people\/$)[^/]+\/?$/.test(path))return '/explore/staff/index.html';
  if(/^\/explore\/(?:parents|finance)\/[^/]+\/?$/.test(path))return path.split('/').slice(0,3).join('/')+'/index.html';
  return path.endsWith('/')?path+'index.html':path;
}
(async()=>{
  const browser=await chromium.launch();
  try{
    for(const width of [390,1440]){
      const ctx=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',colorScheme:width===390?'dark':'light'});
      const unexpected=[];
      await ctx.route('**/*',route=>{
        const req=route.request(),url=new URL(req.url());
        if(url.origin!==origin||req.method()!=='GET'){unexpected.push(req.method());return route.abort();}
        const f=resolve(disk,'.'+fileFor(url.pathname));
        if(!f.startsWith(disk+'/'))return route.abort();
        let data;try{data=readFileSync(f);}catch{return route.fulfill({status:404});}
        return route.fulfill({body:data,contentType:mime[extname(f)]||'application/octet-stream'});
      });
      const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
      for(const [path,ready] of screens){
        await page.goto(origin+path);
        if(ready==='Admissions')await page.getByRole('link',{name:'Admissions',exact:true}).waitFor({timeout:6000});
        else await page.locator(ready).first().waitFor({timeout:6000});
        const text=await page.locator('body').innerText();
        assert.doesNotMatch(text,copy,`${width} ${path}: visible copy`);
        const labels=await page.locator('[aria-label],[title],[placeholder]').evaluateAll(elements=>elements.filter(el=>el.getClientRects().length).flatMap(el=>['aria-label','title','placeholder'].map(attr=>el.getAttribute(attr)||'')));
        assert.doesNotMatch(labels.join('\n'),copy,`${width} ${path}: labels`);
      }
      assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
      await ctx.close();console.log(`PASS ${width}: ${screens.length} visible Staging surfaces, labels, no external requests`);
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
