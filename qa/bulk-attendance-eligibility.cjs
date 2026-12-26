const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const origin='https://colourstrings-portal-staging.pages.dev';
const candidate=path.resolve(process.argv[2]||'deploy'),shots=process.env.CSP_BULK_SHOTS;
const date='2026-12-12',key='cms-portal-guest-v1';
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.json':'application/json'};
const read=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined});let passed=0;
 try{
  for(const [width,height,scale] of [[320,568,2],[390,844,1],[768,900,2],[1280,900,1],[1440,900,1],[1440,900,2]]) for(const colorScheme of ['light','dark']) for(const role of ['teacher','office']) for(const kind of ['mixed','all-cancelled']){
   const ctx=await browser.newContext({viewport:{width,height},colorScheme,serviceWorkers:'block'});
   const forbidden=[];
   await ctx.route('**/*',r=>{const request=r.request(),u=new URL(request.url());if(u.origin!==origin||request.method()!=='GET'){forbidden.push([request.method(),u.origin]);return r.abort();}
    let f=path.resolve(candidate,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));if(!f.startsWith(candidate+path.sep))return r.abort();
    if((!fs.existsSync(f)||!fs.statSync(f).isFile())&&/^\/explore\/staff\/[a-z0-9/-]+$/.test(u.pathname))f=path.join(candidate,'explore/staff/index.html');
    return fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f,contentType:mime[path.extname(f)]||'application/octet-stream'}):r.fulfill({status:404});});
   const page=await ctx.newPage();page.setDefaultTimeout(5000);await page.clock.setFixedTime(new Date(`${date}T12:00:00Z`));
   const go=async(url)=>{assert.equal((await page.goto(origin+url)).status(),200);await page.locator('.hd-avatar').waitFor();};
   const bulk=page.getByRole('button',{name:'All present for the day',exact:true});const count=page.locator('#bulk-register-count');
   try{
    await go('/explore/staff/?role=teacher');const url=`/explore/staff/register/${date}`;await go(url);
    await bulk.click();await page.locator('.reglist .chip.Present').first().waitFor();
    const registerDate=role==='office'?'2026-12-05':date;
    const open=async()=>{
     if(role==='office'){
      await go('/explore/staff/?role=office'); await go('/explore/staff/registers');
      await page.locator('#eTeacher').selectOption('t-maple'); await page.locator('#eDate').selectOption(registerDate);
      await page.getByRole('button',{name:'Open register to edit',exact:true}).press('Enter');
      await page.locator('.officemode .banner.pastb').waitFor();
     }else await go(url);
     await page.locator('.reglist').waitFor();
    };
    await open();
    // The past Office day includes both recurring and date-specific fixture rows.
    const ids=await page.locator('.reglist [data-act=status]').evaluateAll(rows=>rows.map(row=>row.dataset.id));
    assert.ok(ids.length>=2); assert.equal(new Set(ids).size,ids.length); const eligible=ids.at(-1);
    await page.evaluate(({key,date,kind,ids})=>{const state=JSON.parse(localStorage.getItem(key));
     for(const [i,id] of ids.entries()){delete state.marks[id];if(i<ids.length-1||kind==='all-cancelled')state.cancelled[`t-maple@${date}|L|${id.split('@')[0]}`]={reason:'Fictional test cancellation',at:'09:00',label:`Fictional lesson ${i+1}`};}
     localStorage.setItem(key,JSON.stringify(state));
    },{key,date:registerDate,kind,ids});
    await open();
    await page.locator('.reglist').waitFor();if(scale===2)await page.addStyleTag({content:'html{font-size:200% !important}'});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    const before=await read(page);assert.equal(await bulk.count(),kind==='mixed'?1:0);assert.equal(await count.count(),kind==='mixed'?1:0);
    if(kind==='mixed')assert.equal(await count.innerText(),'Marks 1 unmarked lesson');
    if(shots&&scale===1){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,`bulk-${role}-${kind}-${width}-${colorScheme}.png`)});}
    if(kind==='all-cancelled'){
     assert.deepEqual(await read(page),before,'A hidden action causes no write');
     const restore=page.locator(`[data-act=uncx][data-k=${JSON.stringify(`t-maple@${registerDate}|L|${eligible.split('@')[0]}`)}]`);
     await restore.press('Enter');await bulk.waitFor();assert.equal(await count.innerText(),'Marks 1 unmarked lesson');
     const receipt=page.locator('[data-cx-result][role=status]');
     await page.waitForFunction(()=>document.activeElement?.matches('[data-cx-result][role=status]'));
     assert.equal(await receipt.innerText(),'Cancellation undone');
    }
    const ready=await read(page);assert.equal(await bulk.getAttribute('aria-describedby'),'bulk-register-count');
    await bulk.press('Enter');await bulk.waitFor({state:'detached'});
    const after=await read(page);const changed=Object.keys(after.marks).filter(id=>JSON.stringify(ready.marks[id])!==JSON.stringify(after.marks[id]));
    assert.deepEqual(changed,[eligible]);assert.equal(after.marks[eligible].status,'present');
    for(const id of ids.slice(0,-1))assert.equal(after.marks[id],undefined);
    if(role==='office')assert.equal(await page.locator('.officemode .banner.pending,.officemode .banner.cx').count(),0);assert.deepEqual(after.cancelled,ready.cancelled);assert.deepEqual(after.emails,ready.emails);
    assert.deepEqual(forbidden,[]);passed++;
   }catch(err){throw new Error(`${role} ${kind} ${width}px ${scale*100}% ${colorScheme}`,{cause:err});}finally{await ctx.close();}
  }
 }finally{await browser.close();}
 console.log(`Passed ${passed} fictional bulk-attendance cases.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
