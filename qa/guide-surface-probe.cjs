const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = 'https://colourstrings-portal-staging.pages.dev';
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.jpg':'image/jpeg','.svg':'image/svg+xml','.png':'image/png'};
const routes={
  explore:['chooser'],teacher:['home','register','timetable','notes','messages'],office:['home','registers','activity','people','rooms','notes','pupil-page','teacher-profile'],
  parent:['home','timetable','register','reports','invoices','messages','carer-profile'],finance:['balances','exceptions','reminders','deposits','extras','staff','bursary'],
  admissions:['board','application','guide'],
};
const entry={teacher:'/explore/staff/?role=teacher',office:'/explore/staff/?role=office',parent:'/explore/parents/?role=parent',finance:'/explore/finance/'};
const sharedRoutes={teacher:['register','timetable','notes','messages'],office:['registers','activity','people','rooms','notes'],
  parent:['timetable','register','reports','invoices','messages'],finance:['','extras','staff','bursary','exceptions','reminders','deposits']};
const ready={explore:'.guest-roles',admissions:'.ad-board,.ad-detail,.ad-guide'};
const helpByView={
  teacher:{home:'teacher-register',register:'teacher-register',timetable:'teacher-timetable',notes:'teacher-notes',messages:'teacher-messages'},
  office:{home:'office-dashboard',registers:'office-registers',activity:'office-activity',people:'office-people',rooms:'office-rooms',notes:'office-reports','pupil-page':'office-people','teacher-profile':'office-registers'},
  parent:{home:'parent-home',timetable:'parent-timetable',register:'parent-register',reports:'parent-reports',invoices:'parent-invoices',messages:'parent-messages','carer-profile':'parent-home'},
  finance:{balances:'office-finance#family-balances',exceptions:'office-finance#payment-exceptions',reminders:'office-finance#payment-reminders',deposits:'office-finance#deposits',extras:'office-finance#extras-invoices',staff:'office-finance#staff-invoices',bursary:'office-finance#bursary-report'},
};
const contactPath='/explore/staff/teacher-contacts/';
const keys=[...Object.entries(routes).flatMap(([area,views])=>views.map(view=>`${area}/${view}`)),'office/local-people','teacher/sample-invoice','teacher/people-search','teacher/search-profile','parent/teacher-profile','finance/search','finance/family-profile','teachers/directory','teachers/contact','teachers/contact-message'];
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
          // Read the canonical targets from the shared Menu, including small-screen-only entries.
          const base=entry[area].split('?')[0];
          const targets=await page.locator('#portal-menu nav a').evaluateAll(links=>links.map(a=>a.getAttribute('href')));
          const menu=targets.filter(target=>target.startsWith(base)&&target!==`${contactPath}?from=${area}`).map(target=>target.slice(base.length).replace(/\/$/,''));
          const openingHelp='/guide/'+helpByView[area][area==='finance'?'balances':'home'];
          for(const target of targets)assert.ok(target===openingHelp||target.startsWith(base)||target===`${contactPath}?from=${area}`,`Unexpected cross-role Menu link: ${area}/${target}`);
          for(const target of menu)assert.ok(sharedRoutes[area].includes(target),`New Portal navigation item without an inventory entry: ${area}/${target}`);
          if(area==='office')availability['school-onboarding']=menu.includes('onboarding');
        }
        for(const view of views){
          const id=`${area}/${view}`,url=routeFor(area,({'pupil-page':'people','teacher-profile':'registers','carer-profile':'home'})[view]??view);
          const response=await page.goto(origin+url,{waitUntil:'domcontentloaded'});
          assert.equal(response.status(),200,id);
          await page.locator(ready[area]||'.hd-avatar').first().waitFor();
          if(view==='pupil-page'){
            await page.locator('[data-act="pupilopen"]:visible').first().click();
            assert.match(new URL(page.url()).pathname,/\/pupils\//);
          }
          if(view==='teacher-profile'){
            await page.locator('#fTeacher').selectOption('t-oak');
            await page.locator('.dash').getByRole('link',{name:'Idris Bellmere',exact:true}).click();
            await page.getByRole('heading',{level:1,name:'Idris Bellmere'}).waitFor();
            assert.match(new URL(page.url()).pathname,/\/teachers\//);
          }
          if(view==='carer-profile'){
            await page.locator('h2.pagetitle a.person-link').click();
            await page.locator('.family-profile h1').waitFor();
            assert.match(new URL(page.url()).pathname,/\/carers\//);
          }
          if(helpByView[area]) {
            const visibleView=area==='parent' && ['reports','invoices'].includes(view)
              && /^\/explore\/parents\/?$/.test(new URL(page.url()).pathname) ? 'home' : view;
            assert.equal(await page.locator('#portal-menu a[data-portal-guide]').getAttribute('href'),'/guide/'+helpByView[area][visibleView],id+' contextual help');
          }
          if(area==='explore'){
            const links=await page.locator('.guest-roles a').evaluateAll(es=>es.map(e=>new URL(e.href).pathname));
            assert.deepEqual(links,['/explore/staff/','/explore/staff/','/explore/finance/','/explore/parents/','/explore/admissions/'],'Unexpected role inventory');
            availability['school-login']=await page.locator('input[type=password]').count()>0;
            assert.equal(await page.locator('.explore-guide-link').getAttribute('href'),'/guide/','Explore Guide stays local');
          }
          if(area==='finance')assert.ok(new URL(page.url()).pathname.startsWith(`/explore/finance/${view==='balances'?'':view}`),id);
          if(id==='office/people'){assert.ok(await page.locator('.plist a.teacher-contact-link').first().isVisible());assert.ok(await page.getByRole('button',{name:'Add pupil',exact:true}).isVisible());assert.ok(await page.getByRole('button',{name:'Add teacher',exact:true}).isVisible());}
          if(id==='finance/balances')assert.ok(await page.getByRole('button',{name:'Search',exact:true}).isVisible());
          if(area==='admissions')assert.ok(await page.locator({board:'.ad-board',application:'.ad-detail',guide:'.ad-guide'}[view]).isVisible(),id);
          await page.evaluate(async()=>{
            // The responsive bar centers shortcuts in the space left after its logo.
            // Wait for the logo and the ResizeObserver layout before signing pixels.
            const logos=[...document.querySelectorAll('.portal-shared-head > .hd-logo img')].filter(img=>img.checkVisibility());
            await Promise.all([document.fonts.ready,...logos.map(img=>img.decode())]);
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          });
          if(id==='admissions/guide')inApp['/explore/admissions/guide/']=await page.locator('.ad-guide').first().evaluate(e=>e.outerHTML);
          // Include link visuals in the signature so arrow/underline changes cannot
          // leave a screenshot marked current just because the heading stayed put.
          const links=await page.locator('a[href]:visible').evaluateAll(elements=>elements.filter(a=>a.textContent.trim()).map(a=>{
            const style=getComputedStyle(a);
            if(!a.matches('.person-link,.role-profile-link,.ad-person-profile-link,.ad-related-application,.ad-card-application-link')) return [a.textContent.trim(),style.textDecorationLine];
            const inlineArrow=a.querySelector('.person-link-arrow');
            const icon=inlineArrow?getComputedStyle(inlineArrow):getComputedStyle(a,a.matches('.ad-card-application-link')?'::before':'::after');
            const r=a.getBoundingClientRect(), arrow=inlineArrow?.getBoundingClientRect();
            return [a.textContent.trim(),style.textDecorationLine,Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height),icon.clipPath,...(arrow?[Math.round(arrow.x-r.x),Math.round(arrow.y-r.y)]:[])];
          }));
          assert.ok(links.every(([,decoration])=>!decoration.includes('underline')),`${id} has an underlined link at ${width}px ${theme}`);
          const state=await page.evaluate(()=>[...document.querySelectorAll('h1,h2,.portal-shared-head button,.portal-shortcuts a,main nav a,.teacher-contact-link,.explore-guide-link,main [role=tab],main section button')].filter(e=>e.checkVisibility()).slice(0,80).map(e=>{
            const r=e.getBoundingClientRect(),c=getComputedStyle(e);
            return [(e.getAttribute('aria-label')||e.innerText).trim(),Math.round(r.x),Math.round(r.width),Math.round(r.height),c.fontFamily,c.fontSize,c.color,c.backgroundColor];
          }));
          if(id==='teacher/home'){
            const invoice=page.locator('#teacher-sample-invoice');
            const action=invoice.getByRole('button',{name:'Add sample',exact:true});
            assert.ok(await action.isDisabled());
            assert.equal(await invoice.getByRole('combobox',{name:'Pay period',exact:true}).inputValue(),'');
            const facts=await invoice.locator('p:visible,label,select,button,button .bi').evaluateAll(elements=>elements.map(e=>{
              const r=e.getBoundingClientRect(),c=getComputedStyle(e);
              return [e instanceof HTMLSelectElement?e.selectedOptions[0]?.textContent:e.innerText,Math.round(r.x),Math.round(r.width),Math.round(r.height),c.fontSize,c.color,c.backgroundColor,e.matches(':disabled'),e.querySelector('path')?.getAttribute('d')??''];
            }));
            (rendered['teacher/sample-invoice']??=[]).push([width,height,theme,facts]);
          }
          if(id==='teacher/timetable'){
            state.push(...await page.locator('.ttt-row .tt-date > *').evaluateAll(elements=>elements.map(e=>{
              const r=e.getBoundingClientRect(),c=getComputedStyle(e);
              return [e.textContent.trim(),Math.round(r.x),Math.round(r.width),Math.round(r.height),c.fontFamily,c.fontSize,c.color,c.backgroundColor];
            })));
            if(process.env.PORTAL_TIMETABLE_GUIDE_SHOTS){
              const shots=process.env.PORTAL_TIMETABLE_GUIDE_SHOTS; fs.mkdirSync(shots,{recursive:true});
              await page.screenshot({path:path.join(shots,`teacher-timetable--${width<700?'mobile':'desktop'}-${theme}.png`)});
            }
          }
          const signedLinks=links.filter(link=>link.length>2).map(([text,...rest])=>[stableText(text),...rest]);
          (rendered[id]??=[]).push([width,height,theme,state.map(([text,...rest])=>[stableText(text),...rest]),...(signedLinks.length?[signedLinks]:[])]);
          if (id === 'teacher/register') {
            const cue=await page.locator('#bulk-register-count').evaluateAll(elements=>elements.map(e=>{
              const box=e.getBoundingClientRect(),style=getComputedStyle(e);
              return [e.innerText,Math.round(box.width),Math.round(box.height),style.fontSize,style.color];
            }));
            (rendered[id]??=[]).push([width,height,theme,'bulk-attendance-count',cue]);
          }
        }
        if (area==='teacher') {
          await page.goto(origin+entry.teacher);
          await page.getByRole('button',{name:'Search',exact:true}).click();
          const modal=page.locator('#portal-search[open]');
          const input=modal.getByRole('combobox');
          await input.fill('Belmere');
          const match=modal.getByRole('option',{name:'Idris Bellmere Teacher',exact:true});
          await match.waitFor();
          await page.evaluate(()=>document.fonts.ready);
          const state=await modal.locator(':is(h2,input,button)').evaluateAll(elements=>elements.filter(e=>e.checkVisibility()).map(e=>{
            const r=e.getBoundingClientRect(),c=getComputedStyle(e);
            return [(e instanceof HTMLInputElement ? e.value : (e.getAttribute('aria-label')||e.innerText).trim()),Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height),c.color,c.backgroundColor];
          }));
          (rendered['teacher/people-search']??=[]).push([width,height,theme,state]);
          const shots=process.env.PORTAL_SEARCH_GUIDE_SHOTS;
          if (shots) {
            fs.mkdirSync(shots,{recursive:true});
            await page.screenshot({path:path.join(shots,`teacher-people-search--${width<700?'mobile':'desktop'}-${theme}.png`)});
          }
          await input.fill('Maren');
          await modal.getByRole('option',{name:'Maren Whitlock Teacher',exact:true}).click();
          await page.getByRole('heading',{name:'Maren Whitlock',level:1,exact:true}).waitFor();
          const profile = page.getByRole('region',{name:'Teaching areas',exact:true});
          await profile.getByText('Cello',{exact:true}).waitFor();
          assert.equal(await page.getByRole('link',{name:'Contact details',exact:true}).count(),0);
          assert.equal(await page.getByText('School email',{exact:true}).count(),0);
          await page.getByRole('link',{name:'Message teacher',exact:true}).waitFor();
          await page.evaluate(async()=>{
            const logos=[...document.querySelectorAll('.portal-shared-head > .hd-logo img')].filter(img=>img.checkVisibility());
            await Promise.all([document.fonts.ready,...logos.map(img=>img.decode())]);
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          });
          const facts=await page.locator('.card :is(h1,h2,dt,dd,a,button,svg.bi)').evaluateAll(elements=>elements.filter(e=>e.checkVisibility()).map(e=>{
            const r=e.getBoundingClientRect(),c=getComputedStyle(e);
            return [e.textContent.trim(),Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height),c.color,c.backgroundColor,c.textDecorationLine,e.querySelector('path')?.getAttribute('d')??''];
          }));
          (rendered['teacher/search-profile']??=[]).push([width,height,theme,facts]);
          if (shots) await page.screenshot({path:path.join(shots,`teacher-search-profile--${width<700?'mobile':'desktop'}-${theme}.png`)});
          // This is the destructive review state, not submission. Sign its actual visible scope and buttons.
          await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
          await page.goto(origin+'/explore/staff/register/2026-12-12');
          await page.getByRole('button',{name:'Cancel a lesson',exact:true}).click();
          const cancellation=page.getByRole('dialog');
          const scope=cancellation.getByRole('combobox',{name:'What to cancel',exact:true});
          assert.equal(await scope.inputValue(),'lesson');
          assert.ok(await cancellation.getByRole('button',{name:'Review cancellation',exact:true}).isDisabled());
          await scope.selectOption('day');
          await cancellation.getByRole('button',{name:'Review cancellation',exact:true}).click();
          await cancellation.getByRole('button',{name:'Cancel all lessons',exact:true}).waitFor();
          await page.evaluate(()=>document.fonts.ready);
          const cancelState=await cancellation.locator(':is(h3,#cxSummary,button)').evaluateAll(elements=>elements.filter(e=>e.checkVisibility()).map(e=>{
            const r=e.getBoundingClientRect(), c=getComputedStyle(e);
            return [(e.getAttribute('aria-label')||e.innerText).trim(),Math.round(r.x),Math.round(r.width),Math.round(r.height),c.fontSize,c.color,c.backgroundColor];
          }));
          (rendered['teacher/register']??=[]).push([width,height,theme,'cancellation-review',cancelState]);
        }
        if (area==='parent') {
          await page.goto(origin+'/explore/parents/teachers/t-maple');
          await page.getByRole('heading',{name:'Nell Wrenford',exact:true,level:1}).waitFor();
          await page.getByText('Your children with Nell Wrenford',{exact:true}).waitFor();
          const actions=page.locator('.person-actions .profile-action-icon');
          assert.equal(await actions.count(),2);
          await page.evaluate(async()=>{
            await Promise.all([document.fonts.ready,...Array.from(document.querySelectorAll('.portal-shared-head > .hd-logo img')).filter(img=>img.checkVisibility()).map(img=>img.decode())]);
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          });
          const facts=await actions.evaluateAll(elements=>elements.map(e=>{
            const svg=e.querySelector('svg'), label=e.querySelector('span');
            const r=e.getBoundingClientRect(),i=svg.getBoundingClientRect();
            // The icon now lives inside the label span, so measure the words, not the span box.
            const walker=document.createTreeWalker(label,NodeFilter.SHOW_TEXT),rects=[];
            for(let n=walker.nextNode();n;n=walker.nextNode()){if(!n.nodeValue.trim())continue;const rg=document.createRange();rg.selectNodeContents(n);rects.push(...rg.getClientRects());}
            const t={right:Math.max(...rects.map(x=>x.right))};
            return [label.textContent.trim(),Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height),Math.round(i.x),Math.round(i.width),svg.getAttribute('aria-hidden'),svg.querySelector('path,rect').outerHTML,t.right<=i.left];
          }));
          assert.ok(facts.every(fact=>fact[7]==='true'&&fact[9]));
          (rendered['parent/teacher-profile']??=[]).push([width,height,theme,facts]);
          const shots=process.env.PORTAL_SEARCH_GUIDE_SHOTS;
          if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,`parent-teacher-profile--${width<700?'mobile':'desktop'}-${theme}.png`)});}
        }
        if(area==='finance'){
          await page.goto(origin+entry.finance);
          const row=page.locator('.pr-compact-row').filter({hasText:'EX-104'}).first();
          const disclosure=row.locator('summary'); await row.waitFor();
          if(await disclosure.isVisible() && await row.locator('details').getAttribute('open')===null) await disclosure.click();
          await row.getByRole('link',{name:'Glenmere family',exact:true}).first().click();
          const dialog=page.getByRole('dialog',{name:'Glenmere family account'});
          await dialog.getByRole('heading',{name:'Pupils',exact:true}).waitFor();
          const facts=await dialog.locator('h2,h3,dt,dd,.finance-profile-pupils a').evaluateAll(elements=>elements.map(e=>{
            const r=e.getBoundingClientRect(),c=getComputedStyle(e);
            return [e.textContent.trim(),Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height),c.textAlign,c.color,c.backgroundColor,getComputedStyle(e,'::after').clipPath];
          }));
          (rendered['finance/family-profile']??=[]).push([width,height,theme,facts]);
          const shots=process.env.PORTAL_FINANCE_FAMILY_GUIDE_SHOTS;
          if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,`finance-family-profile--${width<700?'mobile':'desktop'}-${theme}.png`)});}
          await dialog.getByRole('button',{name:'Back',exact:true}).click();
          await dialog.waitFor({state:'hidden'});
        }
        if (area==='office') {
          await page.goto(origin+`${contactPath}?from=office`);
          const list=page.locator('.teacher-contact-list');
          await list.waitFor();
          const record=async id=>{
            await page.evaluate(async()=>{
              const logo=[...document.querySelectorAll('.portal-shared-head .hd-logo img')].find(img=>img.checkVisibility());
              await Promise.all([document.fonts.ready,logo?.decode()]);
              await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
            });
            const state=await page.locator('.portal-shared-head :is(button,a),.teacher-contact :is(h1,h2,dt,dd,a,button,label,select,[role=status],li,.teacher-contact-party)').evaluateAll(elements=>elements.filter(e=>e.checkVisibility()).map(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return [(e instanceof HTMLSelectElement ? e.value : (e.getAttribute('aria-label') || e.textContent.trim())),Math.round(r.x),Math.round(r.width),Math.round(r.height),c.color];}));
            (rendered[id]??=[]).push([width,height,theme,state]);
            const shots=process.env.PORTAL_CONTACT_GUIDE_SHOTS;
            if(shots){
              const name={'teachers/directory':'teachers-directory','teachers/contact':'teacher-contact','teachers/contact-message':'teacher-contact-message'}[id];
              fs.mkdirSync(shots,{recursive:true});
              await page.screenshot({path:path.join(shots,`${name}--${width<700?'mobile':'desktop'}-${theme}.png`),fullPage:true});
            }
          };
          await page.getByRole('combobox',{name:'Instrument or class'}).selectOption('Piano');
          await record('teachers/directory');
          await list.locator('a').filter({hasText:'Nell Wrenford'}).click();
          await page.locator('.teacher-contact-email dd').waitFor();
          await record('teachers/contact');
          await page.getByRole('button',{name:'Message teacher',exact:true}).click();
          await page.getByRole('textbox',{name:'Message',exact:true}).waitFor();
          await record('teachers/contact-message');
        }
        assert.deepEqual(forbidden,[]);await ctx.close();
      }
    }
  }finally{await browser.close();}
  return {inventory:keys,availability,inApp,surfaces:Object.fromEntries(Object.entries(rendered).map(([id,s])=>[id,createHash('sha256').update(JSON.stringify(s)).digest('hex')]))};
}
module.exports={probe};
if(require.main===module)probe(path.resolve(process.argv[2]||'deploy'),process.argv.includes('--hosted')).then(v=>console.log(JSON.stringify(v,null,2))).catch(e=>{console.error(e);process.exitCode=1;});
