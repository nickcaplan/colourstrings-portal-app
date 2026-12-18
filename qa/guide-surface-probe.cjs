const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = 'https://colourstrings-portal-staging.pages.dev';
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.jpg':'image/jpeg','.svg':'image/svg+xml','.png':'image/png'};
const routes={
  explore:['chooser'],teacher:['home','register','timetable','notes','messages'],office:['home','registers','activity','people','rooms','notes','pupil-page'],
  parent:['home','timetable','register','reports','invoices','messages'],finance:['balances','exceptions','reminders','deposits','extras','staff','bursary'],
  admissions:['board','application','guide'],
};
const entry={teacher:'/explore/staff/?role=teacher',office:'/explore/staff/?role=office',parent:'/explore/parents/?role=parent',finance:'/explore/finance/'};
const nav={teacher:{home:'home',day:'register',timetable:'timetable',notes:'notes'},office:{home:'home',registers:'registers',activity:'activity',people:'people',rooms:'rooms',notes:'notes'},parent:{home:'home',timetable:'timetable',register:'register',reports:'reports',invoices:'invoices'},finance:{balances:'balances',exceptions:'exceptions',reminders:'reminders',deposits:'deposits',extras:'extras',staff:'staff',bursary:'bursary'}};
const navSelector={teacher:'.ptabs [data-tab]',office:'.ptabs [data-tab]',parent:'.ptabs [data-tab]',finance:'.pr-staging-sections [data-tab]'};
const ready={explore:'.guest-roles',admissions:'.ad-board,.ad-detail,.ad-guide'};
const keys=[...Object.entries(routes).flatMap(([area,views])=>views.map(view=>`${area}/${view}`)),'office/local-people','finance/search'];
function routeFile(root,request){
  const parsed=new URL(request); let p=parsed.pathname;
  let full=path.resolve(root,'.'+p+(p.endsWith('/')?'index.html':''));
  if(!full.startsWith(root+path.sep)) return null;
  if(!fs.existsSync(full)||!fs.statSync(full).isFile()){const m=p.match(/^\/explore\/(staff|parents|finance)\/[^.]+$/);if(m)full=path.join(root,'explore',m[1],'index.html');}
  return fs.existsSync(full)&&fs.statSync(full).isFile()?full:null;
}
const routeFor=(area,view)=>area==='explore'?'/explore/':area==='admissions'?({board:'/explore/admissions/',application:'/explore/admissions/?application=ADM-101',guide:'/explore/admissions/guide/'}[view]):view==='home'||(area==='finance'&&view==='balances')?entry[area]:`${entry[area].split('?')[0]}${view}`;
const stableText=t=>t.trim().replace(/\s+/g,' ').replace(/\b\d{1,2}(?:st|nd|rd|th)? [A-Z][a-z]+(?: 20\d\d)?\b/g,'[date]');
async function probe(root,hosted=false){
  const browser=await chromium.launch(); const rendered={}, availability={}, inApp={};
  try {
    for(const [width,height,theme] of [[390,800,'light'],[390,800,'dark'],[1440,900,'light'],[1440,900,'dark']]){
      for(const [area,views] of Object.entries(routes)){
        const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<700,colorScheme:theme,serviceWorkers:'block'});
        const forbidden=[];
        await ctx.route('**/*',r=>{
          const req=r.request(),u=new URL(req.url());
          if(u.origin!==origin||req.method()!=='GET'){forbidden.push(req.method());return r.abort();}
          if(hosted)return r.continue();
          const file=routeFile(root,u.href);return file?r.fulfill({status:200,body:fs.readFileSync(file),contentType:mime[path.extname(file)]||'application/octet-stream'}):r.fulfill({status:404});
        });
        const page=await ctx.newPage();
        if(entry[area]){
          await page.goto(origin+entry[area]);await page.locator('.hd-avatar').first().waitFor();
          // Desktop and mobile markup share the same items. Read the full mobile list, including gated entries and items under More.
          const renderedNav=await page.locator('dialog.section-panel [data-tab]').evaluateAll(es=>es.map(e=>e.getAttribute('data-tab')));
          for(const key of renderedNav)assert.ok(nav[area][key],`New Portal navigation item without an inventory entry: ${area}/${key}`);
          if(area==='office')availability['school-onboarding']=renderedNav.includes('onboarding');
        }
        for(const view of views){
          const id=`${area}/${view}`,url=routeFor(area,view==='pupil-page'?'people':view);
          const response=await page.goto(origin+url,{waitUntil:'domcontentloaded'});
          assert.equal(response.status(),200,id);
          await page.locator(ready[area]||'.hd-avatar').first().waitFor();
          if(view==='pupil-page'){
            await page.locator('[data-act="pupilopen"]:visible').first().click();
            assert.match(new URL(page.url()).pathname,/\/pupils\//);
          }
          if(area==='explore'){
            const links=await page.locator('.guest-roles a').evaluateAll(es=>es.map(e=>new URL(e.href).pathname));
            assert.deepEqual(links,['/explore/staff/','/explore/staff/','/explore/finance/','/explore/parents/','/explore/admissions/'],'Unexpected role inventory');
            availability['school-login']=await page.locator('input[type=password]').count()>0;
          }
          if(area==='finance')assert.ok(new URL(page.url()).pathname.startsWith(`/explore/finance/${view==='balances'?'':view}`),id);
          if(id==='office/people'){assert.ok(await page.getByRole('button',{name:'Add pupil',exact:true}).isVisible());assert.ok(await page.getByRole('button',{name:'Add teacher',exact:true}).isVisible());}
          if(id==='finance/balances')assert.ok(await page.getByRole('button',{name:'Search',exact:true}).isVisible());
          if(area==='admissions')assert.ok(await page.locator({board:'.ad-board',application:'.ad-detail',guide:'.ad-guide'}[view]).isVisible(),id);
          await page.evaluate(()=>document.fonts.ready);
          if(id==='admissions/guide')inApp['/explore/admissions/guide/']=await page.locator('.ad-guide').first().evaluate(e=>e.outerHTML);
          const state=await page.evaluate(()=>[...document.querySelectorAll('h1,h2,.ptabs button,main nav a,main [role=tab],main section button')].filter(e=>e.checkVisibility()).slice(0,80).map(e=>{
            const r=e.getBoundingClientRect(),c=getComputedStyle(e);
            return [(e.getAttribute('aria-label')||e.innerText).trim(),Math.round(r.x),Math.round(r.width),Math.round(r.height),c.fontFamily,c.fontSize,c.color,c.backgroundColor];
          }));
          (rendered[id]??=[]).push([width,height,theme,state.map(([text,...rest])=>[stableText(text),...rest])]);
        }
        assert.deepEqual(forbidden,[]);await ctx.close();
      }
    }
  }finally{await browser.close();}
  return {inventory:keys,availability,inApp,surfaces:Object.fromEntries(Object.entries(rendered).map(([id,s])=>[id,createHash('sha256').update(JSON.stringify(s)).digest('hex')]))};
}
module.exports={probe};
if(require.main===module)probe(path.resolve(process.argv[2]||'deploy'),process.argv.includes('--hosted')).then(v=>console.log(JSON.stringify(v,null,2))).catch(e=>{console.error(e);process.exitCode=1;});
