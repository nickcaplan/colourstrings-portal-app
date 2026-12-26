const {chromium}=require('playwright');const a=require('node:assert/strict');const fs=require('fs');const path=require('path');
const stage='https://colourstrings-portal-staging.pages.dev', old='https://staging.colourstrings-portal.pages.dev', prod='https://colourstrings-portal.pages.dev';
const live=process.argv.includes('--live');const dist=path.resolve(process.env.PORTAL_CANDIDATE||'deploy');const shots=process.env.PORTAL_PROOF;const types={'.html':'text/html','.css':'text/css','.js':'application/javascript','.mjs':'application/javascript','.json':'application/json','.svg':'image/svg+xml','.jpg':'image/jpeg'};
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--no-sandbox']});try{
 for(const width of [320,390,1440]){
  const c=await b.newContext({viewport:{width,height:900},isMobile:width<600,hasTouch:width<600,serviceWorkers:'block'});const blocked=[],errors=[];
  await c.route('**/*',r=>{const u=new URL(r.request().url());if(![stage,old,prod].includes(u.origin)||r.request().method()!=='GET'){blocked.push(r.request().method());return r.abort()}if(live)return r.continue();let f=path.resolve(dist,'.'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname));if((!fs.existsSync(f)||fs.statSync(f).isDirectory())&&!path.extname(u.pathname)&&/^\/explore\/(staff|parents)\//.test(u.pathname)) f=path.join(dist,'explore',u.pathname.split('/')[2],'index.html');if(!fs.existsSync(f)&&/^\/explore\/finance\/(?:balances|exceptions|reminders|deposits|extras|staff|bursary)\/?$/.test(u.pathname)) f=path.join(dist,'explore/finance/index.html');if(!f.startsWith(dist+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()) return r.fulfill({status:404});return r.fulfill({body:fs.readFileSync(f),headers:u.pathname.startsWith('/explore/')?{'Content-Security-Policy':"default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src 'none'; form-action 'none'; worker-src 'self'; object-src 'none'; base-uri 'self'",'content-type':types[path.extname(f)]||'application/octet-stream'}:{'content-type':types[path.extname(f)]||'application/octet-stream'}});});
  const p=await c.newPage();p.setDefaultTimeout(5500);p.on('pageerror',e=>errors.push(e.message));
  const goto=async(h,route)=>{const res=await p.goto(h+route);a.equal(res.status(),200,h+route);};
  const reset=async()=>p.evaluate(()=>localStorage.clear());
  const fit=async()=>a.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`horizontal overflow at ${width}`);
  const save=async label=>{if(shots){fs.mkdirSync(shots,{recursive:true});await p.screenshot({path:path.join(shots,`${label}-${width}.png`)});}};
  const fresh='/explore/';
  for(const [route,sel] of [['/explore/staff/timetable','[data-act="ttab"][data-tab="timetable"]'],['/explore/staff/people','[data-act="otab"][data-tab="people"]'],['/explore/parents/messages','[data-act="tab"][data-tab="messages"],.hd-msg.on']]){
   await goto(stage,fresh);await reset();await goto(stage,route);await p.locator('.hd-avatar').waitFor();a.ok(await p.locator(sel).count());a.equal(await p.getByRole('navigation',{name:'Choose a role'}).count(),0);a.ok(p.url().includes(route)); await p.reload();await p.locator('.hd-avatar').waitFor();a.ok(p.url().includes(route));
   if(route==='/explore/staff/timetable'){
     const dates=p.locator('.ttt-row'); await dates.first().waitFor();
     const cards=await dates.evaluateAll(rows=>rows.map(row=>({iso:row.dataset.d, label:row.getAttribute('aria-label'), hidden:row.querySelector('.tt-date').getAttribute('aria-hidden'), date:[...row.querySelector('.tt-date').children].filter(el=>el.checkVisibility()).map(el=>el.textContent.trim())})));
     a.ok(cards.length>=7);
     for(const {iso,label,hidden,date} of cards){
       const d=new Date(`${iso}T12:00:00Z`);
       const weekday=d.toLocaleDateString('en-GB',{weekday:'short',timeZone:'UTC'});
       const month=d.toLocaleDateString('en-GB',{month:'short',timeZone:'UTC'});
       const day=d.getUTCDate();
       const ordinal=`${day}${day%100>=11&&day%100<=13?'th':['th','st','nd','rd'][day%10]??'th'}`;
       a.deepEqual(date,[weekday,ordinal,month],`Only one visible date for ${iso}`);
       const longWeekday=d.toLocaleDateString('en-GB',{weekday:'long',timeZone:'UTC'});
       const longMonth=d.toLocaleDateString('en-GB',{month:'long',timeZone:'UTC'});
       a.equal(label,`Open the register for ${longWeekday} ${ordinal} ${longMonth}`);
       a.equal(hidden,'true');
     }
     await fit(); await dates.first().scrollIntoViewIfNeeded(); await save('teacher-timetable-dates');
     await dates.first().click(); await p.waitForURL(`**/explore/staff/register/${cards[0].iso}`);
     console.log(`PASS ${width}px: ${cards.length} timetable cards show each date once, with full Register button labels and dated navigation`);
   }
  }
  await goto(stage,fresh);await reset();await goto(stage,'/explore/parents/invoices/FAM-204?role=parent');await p.getByRole('heading',{name:'Choose the Parent view to see invoices',exact:true}).waitFor();a.deepEqual(await p.evaluate(()=>Object.keys(localStorage)),[]);
  await goto(stage,'/explore/parents/messages');await p.locator('.hd-avatar').waitFor();await goto(stage,'/explore/parents/invoices/FAM-204');await p.getByRole('heading',{name:'Choose the Parent view to see invoices',exact:true}).waitFor();
  await goto(stage,fresh);await p.getByRole('link',{name:'Parent',exact:true}).click();await p.locator('.hd-avatar').waitFor();await goto(stage,'/explore/parents/invoices/FAM-204');await p.getByRole('heading',{name:'Autumn term tuition',exact:true}).waitFor();
  await goto(stage,fresh);await reset();await goto(stage,'/explore/finance/');await p.locator('.pr-panel').getByRole('heading',{name:'Family balances',exact:true}).waitFor();await fit();
  {const btn=p.getByRole('button',{name:'Menu',exact:true}), search=p.getByRole('button',{name:'Search',exact:true});
   const left=await btn.boundingBox(), right=await search.boundingBox(); a.ok(left.x<right.x&&Math.abs(left.y-right.y)<4,'header controls stay in one row');
   const shortcuts=p.locator('.portal-shortcuts');
   a.equal(await shortcuts.isVisible(),width===1440);
   await btn.click(); const menu=p.getByRole('dialog',{name:'Menu',exact:true}); await menu.waitFor();
   await save(width===1440?'desktop-shared-menu':'phone-shared-menu');
   await menu.getByRole('link',{name:'Payment exceptions',exact:true}).click();
   await p.locator('.pr-panel').getByRole('heading',{name:'Payment exceptions',exact:true}).waitFor(); a.ok(await btn.isVisible());}
  if(width<600){
    const phoneHeight=width===320?568:744;
    await p.setViewportSize({width,height:phoneHeight});
    const checkComplete=async(selector,min)=>{
      const visible=await p.locator(selector).evaluateAll(rows=>rows.filter(row=>{const r=row.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}).length);
      a.ok(visible>=min,`${width}×${phoneHeight}: only ${visible} complete Finance rows in ${p.url()}`);
    };
    await goto(stage,'/explore/finance/');
    const balances=p.locator('.pr-compact-row');
    await balances.first().waitFor();
    const search=p.getByRole('combobox',{name:'Find family or invoice',exact:true});
    const status=p.getByRole('button',{name:'Show: All families',exact:true});
    const totals=p.getByRole('button',{name:'Totals',exact:true});
    const amounts=p.locator('#pr-ar-totals');
    a.equal(await search.getAttribute('placeholder'),'Search for family');
    a.equal(await totals.getAttribute('aria-expanded'),'false');
    a.equal(await amounts.isVisible(),false);
    a.equal(await balances.count(),4);
    await checkComplete('.pr-compact-row',4);
    a.ok(await balances.first().evaluate(el=>el.getBoundingClientRect().top<=325),'The first family should start before 325px');
    const filterBox=await status.boundingBox(), totalsBox=await totals.boundingBox();
    a.equal(filterBox.y,totalsBox.y);a.equal(filterBox.height,totalsBox.height);
    const checkControls=async()=>{
      for(const field of [search,status,totals]){
        const box=await field.boundingBox();a.ok(box.height>=44&&box.width>=44&&box.x>=0&&box.x+box.width<=width);
      }
    };
    await checkControls();
    await status.focus();await p.keyboard.press('Enter');
    const statusSheet=p.getByRole('dialog',{name:'Show',exact:true});
    a.equal(await statusSheet.getByRole('option',{name:'All families',exact:true}).getAttribute('aria-selected'),'true');
    await p.keyboard.press('Escape');a.equal(await status.evaluate(el=>el===document.activeElement),true);
    await totals.focus();await p.keyboard.press('Enter');
    a.equal(await totals.getAttribute('aria-expanded'),'true');
    a.match(await amounts.innerText(),/Outstanding in total\s+£456\.00/);
    a.ok(await totals.evaluate(el=>el.matches(':focus-visible')&&getComputedStyle(el).outlineStyle==='solid'));
    await p.keyboard.press('Enter');a.equal(await amounts.isVisible(),false);
    await search.fill('EX-128');a.equal(await balances.count(),1);a.match(await balances.first().innerText(),/Sorrelby family/);
    await search.fill('');a.equal(await balances.count(),4);await p.keyboard.press('Escape');
    if(width===320){
      const large=await p.addStyleTag({content:'html{font-size:200%!important}'});
      await checkControls();await fit();
      a.ok((await totals.boundingBox()).y>(await status.boundingBox()).y,'Status and Totals wrap naturally when enlarged');
      await large.evaluate(el=>el.remove());
    }
    const summaries=balances.locator('summary');
    const due=summaries.filter({hasText:'EX-104'}), booked=summaries.filter({hasText:'EX-128'});
    a.match(await due.innerText(),/Due now £108\.00\s+Outstanding in total £216\.00/);
    a.match(await booked.innerText(),/Outstanding in total £240\.00\s+Nothing due now/);
    a.match(await summaries.filter({hasText:'EX-142'}).innerText(),/Credit balance £25\.00/);
    a.match(await summaries.filter({hasText:'EX-136'}).innerText(),/Paid/);
    for(const e of await summaries.all()){
      const box=await e.boundingBox();a.ok(box.height>=44&&box.width>=44);
    }
    await due.focus();await p.keyboard.press('Tab');await p.keyboard.press('Shift+Tab');
    a.ok(await due.evaluate(e=>e.matches(':focus-visible')&&getComputedStyle(e).outlineStyle==='solid'));
    await p.keyboard.press('Enter');a.ok(await due.evaluate(e=>e.parentElement.open));
    await p.getByRole('button',{name:'Open reminder',exact:true}).waitFor();
    await p.keyboard.press('Enter');a.equal(await due.evaluate(e=>e.parentElement.open),false);
    await goto(stage,'/explore/finance/exceptions');
    a.match(await p.locator('.pr-compact-row summary').last().innerText(),/Returned[\s\S]*-£95\.00/);
    await checkComplete('.pr-compact-row',3);
    await goto(stage,'/explore/finance/deposits');
    await p.locator('#pr-dep-rows .pr-compact-row summary').first().waitFor();
    a.equal(await p.locator('#pr-dep-rows .pr-compact-row summary').count(),4);
    await checkComplete('#pr-dep-rows .pr-compact-row',4);
    a.match(await p.locator('#pr-dep-rows .pr-compact-row summary').first().innerText(),/Held £25\.00/);
    await goto(stage,'/explore/finance/extras');
    const extra=p.locator('.pr-compact-row summary').first();
    a.match(await extra.innerText(),/Marked for next invoice[\s\S]*Extra amount £18\.00/);
    await checkComplete('.pr-compact-row',3);
    await extra.tap();a.ok(p.url().endsWith('/extras'));
    await p.getByRole('link',{name:'Preview invoice PDF X-211',exact:true}).waitFor();
    await p.setViewportSize({width,height:900});
  }
  const openSearch=async()=>{await p.getByRole('button',{name:'Search',exact:true}).click();return p.locator('#portal-search');};
  let dlg=await openSearch(); await dlg.locator('#portal-query').fill('EX-104');await dlg.getByText('Glenmere family',{exact:true}).waitFor();await save('header-search');await dlg.getByText('Glenmere family',{exact:true}).click();await p.locator('.pr-panel').getByRole('heading',{name:'Family balances',exact:true}).waitFor();a.equal(await p.locator('#pr-ar-query').inputValue(),'EX-104');a.equal(await p.locator('.pr-list > li').count(),1);
  const invoiceDetails=p.locator('.pr-compact-row summary:visible');if(await invoiceDetails.count())await invoiceDetails.click();await p.getByRole('button',{name:'Open reminder',exact:true}).click();await p.getByRole('button',{name:'Prepare reminder',exact:true}).click();for(const name of ['Remy Glenmere','Willa Glenmere']) await p.getByRole('checkbox',{name,exact:true}).waitFor();await fit();await save('recipient-surnames');
  const pdfLink=p.getByRole('link',{name:'Preview invoice PDF EX-104',exact:true});
  let downloads=0;p.on('download',()=>downloads++);await pdfLink.click();const pdf=p.getByRole('dialog',{name:'Invoice preview'});await pdf.locator('canvas').waitFor();const zoom=pdf.getByRole('button',{name:'Larger view'});await zoom.click();a.equal(await zoom.getAttribute('aria-pressed'),'true');await zoom.click();
  await pdf.getByText('Read invoice text',{exact:true}).click();a.match(await pdf.locator('pre').innerText(),/EX-104/);a.match(await pdf.locator('pre').innerText(),/Not a payment request/);await pdf.getByText('Read invoice text',{exact:true}).click();await save('pdf-preview');
  const closePdf=pdf.getByRole('button',{name:'Close',exact:true});
  a.ok(await closePdf.evaluate(button => !!button.querySelector('svg[aria-hidden=true]') && !button.textContent.trim() && button.offsetWidth>=44 && button.offsetHeight>=44));
  await closePdf.click();await pdf.waitFor({state:'detached'});a.equal(await pdfLink.evaluate(e=>e===document.activeElement),true);
  await pdfLink.click();await pdf.waitFor();await p.keyboard.press('Escape');await pdf.waitFor({state:'detached'});a.equal(await pdfLink.evaluate(e=>e===document.activeElement),true);a.equal(downloads,0);
  const result=await openSearch();await result.locator('#portal-query').fill('Deposits');await result.getByText('Deposits',{exact:true}).click();await p.locator('.pr-panel').getByRole('heading',{name:'Deposits',exact:true}).waitFor();await fit();
  await p.reload();await p.locator('.pr-panel').getByRole('heading',{name:'Deposits',exact:true}).waitFor();
  if(!live){
    await p.getByRole('button',{name:'Notifications',exact:true}).click();await p.getByText('No notifications yet.',{exact:true}).waitFor();await p.keyboard.press('Escape');
    await p.getByRole('button',{name:'Messages',exact:true}).click();await p.getByText('No messages yet.',{exact:true}).waitFor();
    await goto(stage,'/explore/');await p.getByRole('link',{name:'Parent',exact:true}).click();await p.locator('.hd-avatar').waitFor();
    await p.locator('.hd-avatar').click();await p.getByRole('menuitem',{name:'Take a tour',exact:true}).click();
    await p.locator('[data-tour=next]').click();await p.locator('[data-tour=next]').click();
    await p.locator('.tour-card').getByText('Save an absence report. The school is not notified.',{exact:true}).waitFor();
    await p.locator('[data-tour=skip]').click();
    await p.getByRole('button',{name:'Report an absence',exact:true}).click();
    const absence=p.getByRole('dialog');
    if(await absence.locator('[data-act=pickkid]').count())await absence.locator('[data-act=pickkid]').first().click();
    await absence.locator('[data-act=pick]').first().click();
    await absence.getByRole('button',{name:'Save absence report',exact:true}).click();
    const editReport=p.locator('.upc [data-act=edit]').first();
    const reviewRemoval=async()=>{
      const dialog=p.getByRole('dialog');
      await dialog.locator('[data-act=editdate][aria-checked=true]').click();
      await dialog.getByRole('button',{name:'Remove report',exact:true}).click();
      const warning=dialog.getByText(/^Remove this absence report for .+\? The school is not notified\.$/);
      await warning.waitFor();
      a.doesNotMatch(await dialog.innerText(),/teacher and office will no longer see it/);
      return dialog;
    };
    await editReport.click();
    let removal=await reviewRemoval();
    const beforeRemoval=await p.locator('.upc [data-act=edit]').count();
    await removal.getByRole('button',{name:'Keep it',exact:true}).click();
    await removal.getByRole('button',{name:'Save changes',exact:true}).waitFor();
    a.equal(await p.locator('.upc [data-act=edit]').count(),beforeRemoval);
    removal=await reviewRemoval();
    await removal.getByRole('button',{name:'Yes, remove it',exact:true}).click();
    await removal.waitFor({state:'detached'});
    a.equal(await p.locator('.upc [data-act=edit]').count(),beforeRemoval-1);
    await goto(stage,'/explore/parents/messages');await p.getByRole('button',{name:'New message',exact:true}).click();
    await p.locator('#pnTeacher').selectOption('finance');await p.locator('#pnSubj').fill('Fictional invoice question');await p.locator('#pnBody').fill('Could Finance confirm the invoice balance?');await p.getByRole('button',{name:'Save message',exact:true}).click();
    await goto(stage,'/explore/finance/');await p.getByRole('button',{name:'Notifications, unread',exact:true}).click();await save('finance-notifications');
    await p.getByRole('button',{name:/message from.*fictional invoice question/i}).click();await p.getByText('Could Finance confirm the invoice balance?',{exact:true}).waitFor();await fit();
    await p.getByRole('button',{name:'Reply',exact:true}).click();await p.getByRole('textbox',{name:/Reply to/}).fill('Fictional reply: the balance is shown in the example invoice.');await save('finance-messages');
    await p.getByRole('button',{name:'Save reply',exact:true}).click();await p.getByText('Reply saved. Not sent.',{exact:true}).waitFor();
    await goto(stage,'/explore/parents/messages');await p.getByText('Fictional reply: the balance is shown in the example invoice.',{exact:true}).waitFor();
  }
  if(!live){for(const host of [old,prod]){await goto(host,fresh);await reset();await goto(host,'/explore/finance/');await p.getByRole('heading',{name:'Choose the Finance view',exact:true}).waitFor();a.equal(await p.getByRole('button',{name:'Search',exact:true}).count(),0);}}
  a.deepEqual(blocked,[]);a.deepEqual(errors,[]);await c.close();console.log(`PASS ${width}px routing, invoice guard, Finance navigation/search, surnames, PDF, local Messages and bell`);
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
