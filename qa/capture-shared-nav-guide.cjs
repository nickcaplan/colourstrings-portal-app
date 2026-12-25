const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const stage = 'https://colourstrings-portal-staging.pages.dev';
const root = path.resolve(process.env.PORTAL_CANDIDATE || 'deploy');
const out = process.env.CSP_GUIDE_SHOTS || 'guide-capture-output';
const mime = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.json':'application/json'};
(async () => {
 const browser = await chromium.launch(); fs.mkdirSync(out,{recursive:true});
 try {
  for (const [width,height,layout] of [[390,850,'mobile'],[1440,900,'desktop']]) for(const colorScheme of ['light','dark']) {
   const context=await browser.newContext({viewport:{width,height},colorScheme,hasTouch:width<700,isMobile:width<700,locale:'en-GB',serviceWorkers:'block'});
   await context.route('**/*',route=>{
    const req=route.request(), u=new URL(req.url()); if(u.origin!==stage||req.method()!=='GET')return route.abort();
    const pathname=/^\/explore\/finance\/[^/]+\/?$/.test(u.pathname)?'/explore/finance/':u.pathname;
    let file=path.join(root,pathname,pathname.endsWith('/')?'index.html':'');
    if ((!fs.existsSync(file) || !fs.statSync(file).isFile()) && !path.extname(pathname) && /^\/explore\/(staff|parents)\//.test(pathname)) file=path.join(root,pathname.split('/').slice(0,3).join('/'),'index.html');
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()) return route.fulfill({status:404});
    return route.fulfill({path:file,contentType:mime[path.extname(file)]||'application/octet-stream'});
   });
   const page=await context.newPage();page.setDefaultTimeout(4500);
   await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
   const button=(name)=>page.getByRole('button',{name,exact:true});
   const goto=async url=>{ const response=await page.goto(stage+url);assert.equal(response.status(),200,url); };
   const cleanShot=async(name,wait)=>{
    if(wait) await wait.waitFor();
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({fullPage:['teacher-contact','office-people','office-teacher-profile'].includes(name),path:`${out}/${name}--${layout}-${colorScheme}.png`});
    console.log(layout,colorScheme,name);
   };
   const goRole=async(name)=>{await goto('/explore/');await page.getByRole('link',{name,exact:true}).click();await page.locator('.hd-avatar').waitFor();};
   const visit=async(route)=>{await goto(route);await page.locator('.hd-avatar').waitFor();};
   await goto('/explore/');await cleanShot('explore-colourstrings',page.getByRole('heading',{name:'Explore Colourstrings'}));
   await goRole('Teacher');
   await button('Menu').click();await cleanShot('section-menu',page.locator('#portal-menu[open]'));
   await page.keyboard.press('Escape');await page.locator('#portal-menu').waitFor({state:'hidden'});
   await page.locator('.hd-avatar').click();await cleanShot('account-menu',page.getByRole('menuitem',{name:'Take a tour',exact:true}));
   await visit('/explore/staff/register/2026-12-12');
   await cleanShot('teacher-register',page.locator('.reglist').first());
   await page.locator('.reglist [data-act=status]').first().click();
   await cleanShot('register-status',page.locator('.sheet.on'));
   await page.keyboard.press('Escape');await page.locator('.sheet.on').waitFor({state:'hidden'});
   await page.locator('.reglist [data-act=note]').first().click();
   await cleanShot('note-dialog',page.locator('.sheet.on'));
   await visit('/explore/staff/timetable');await cleanShot('teacher-timetable',page.locator('.ttcard'));
   await visit('/explore/staff/messages');await button('New message').click();
   await cleanShot('message-composer',button('Save message'));
   await page.locator('[data-act=tcto]').click();await cleanShot('recipient-picker',page.getByRole('heading',{name:'Choose recipients'}));
   await goRole('Teacher');await page.getByText('Staff invoice',{exact:true}).first().scrollIntoViewIfNeeded();
   await button('Submit invoice').evaluate(button=>button.closest('.card, section').scrollIntoView({block:'start',behavior:'instant'}));
   await cleanShot('teacher-staff-invoice',button('Submit invoice'));
   await goRole('Office');await cleanShot('office-home',page.locator('.hd-avatar'));
   for(const section of ['registers','people','rooms','activity']){
    await visit('/explore/staff/'+section);
    await cleanShot('office-'+section,page.locator('.portal-shortcuts a[aria-current="page"]').count() && width>=700 ? page.locator('.portal-shortcuts a[aria-current="page"]') : page.locator('.content').first());
   }
   await visit('/explore/staff/registers');
   await page.locator('#fTeacher').selectOption('t-oak');
   await page.locator('.dash').getByRole('link',{name:'Idris Bellmere',exact:true}).click();
   await cleanShot('office-teacher-profile',page.getByRole('heading',{level:1,name:'Idris Bellmere'}));
   await visit('/explore/staff/people');
   await page.locator('.plist .teacher-contact-link').filter({hasText:'Nell Wrenford'}).click();
   await cleanShot('teacher-contact',page.locator('.teacher-contact-email'));
   await page.getByRole('link',{name:'Teachers',exact:true}).click();
   await page.getByRole('combobox',{name:'Instrument or class'}).selectOption('Piano');
   await cleanShot('teacher-directory',page.locator('.teacher-contact-list'));
   await page.locator('.teacher-contact-link').filter({hasText:'Nell Wrenford'}).click();
   await button('Message teacher').click();
   await cleanShot('teacher-contact-message',page.getByRole('textbox',{name:'Message',exact:true}));
   await goRole('Parent');await cleanShot('parent-home',button('Report an absence'));
   await page.locator('h2.pagetitle a.person-link').click();
   await cleanShot('parent-profile',page.locator('.family-profile h1'));
   await button('Back').click();await button('Report an absence').waitFor();
   await button('Report an absence').click();await cleanShot('absence-dialog',page.getByRole('dialog'));
   for(const [section,shot] of [['timetable','parent-timetable'],['register','parent-register']]){await visit('/explore/parents/'+section);await cleanShot(shot,page.locator('.content').first());}
   await visit('/explore/parents/invoices/FAM-204');
   if(width<700)await page.getByText('Details',{exact:true}).click();
   await cleanShot('parent-billing',button('Ask Finance'));
   await visit('/explore/finance/');await cleanShot('finance-controls',page.locator('#pr-ar-heading'));
   await button('Menu').click();await cleanShot('finance-sections',page.locator('#portal-menu[open]'));
   await visit('/explore/finance/exceptions/');await button('Returned').click();
   await cleanShot('finance-exceptions',page.locator('#pr-ex-heading'));
   await visit('/explore/finance/staff/');await cleanShot('finance-review',page.locator('#pr-si-heading'));
   await context.close();
  }
 } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
