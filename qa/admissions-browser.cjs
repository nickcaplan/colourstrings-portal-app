const assert = require('node:assert/strict');
const {readFileSync, mkdirSync} = require('node:fs');
const {resolve, extname, sep} = require('node:path');
const {chromium} = require('playwright');
const canonical='https://colourstrings-portal-staging.pages.dev';
const dist=resolve(process.env.PORTAL_CANDIDATE||'deploy');
const shots=process.env.PORTAL_PROOF;
const hosted=process.env.PORTAL_ADMISSIONS_HOSTED==='1';
const type={'.html':'text/html','.js':'application/javascript','.json':'application/json','.css':'text/css','.jpg':'image/jpeg','.svg':'image/svg+xml'};
(async()=>{
 const browser=await chromium.launch(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN,args:['--no-sandbox']}:{});
 try{
  for(const [width,colorScheme] of [[320,'light'],[360,'light'],[390,'light'],[390,'dark'],[1440,'light'],[1440,'dark']]){
   const ctx=await browser.newContext({viewport:{width,height:850},hasTouch:width<600,isMobile:width<600,colorScheme,serviceWorkers:'block'});
   const bad=[],errors=[]; let runtime=false, badMarker=false;
   await ctx.route('**/*',r=>{
    const req=r.request(),url=new URL(req.url());
    if(hosted) return url.origin===canonical&&req.method()==='GET'?r.continue():r.abort();
    if(![canonical,'https://colourstrings-portal.pages.dev'].includes(url.origin)||req.method()!=='GET'){bad.push(req.method());return r.abort();}
    if(url.pathname==='/portal-runtime.json'&&runtime) return r.fulfill({contentType:'application/json',body:'{}'});
    if(url.pathname==='/explore/guest-config.json'&&badMarker) return r.fulfill({contentType:'application/json',body:'{"data":"school"}'});
    const f=resolve(dist,'.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));
    if(!f.startsWith(dist+sep))return r.abort();
    let body; try{body=readFileSync(f);}catch{return r.fulfill({status:404});}
    return r.fulfill({body,headers:{'content-type':type[extname(f)]||'application/octet-stream','Content-Security-Policy':"default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src 'none'; form-action 'none'; object-src 'none'; base-uri 'self'"}});
   });
   const page=await ctx.newPage();page.setDefaultTimeout(5000);page.on('pageerror',err=>errors.push(err.message));
   const verifyLayout=async()=>assert.deepEqual(await page.evaluate(()=>[document.documentElement.scrollWidth<=innerWidth,[...document.querySelectorAll('.ad-shell :is(button,.notebtn)')].filter(x=>x.getBoundingClientRect().height<44).length]),[true,0]);
   const save=async label=>{if(shots){mkdirSync(shots,{recursive:true});await page.screenshot({path:resolve(shots,`admissions-${label}-${width}-${colorScheme}.png`)});}};
   const button=(name)=>page.getByRole('button',{name,exact:true});
   const heading=(name)=>page.getByRole('heading',{name,exact:true});
   const action=async name=>{await button(name).click();await button('Record in this example').click();};
   await page.goto(canonical+'/explore/');
   await page.getByRole('link',{name:'Admissions',exact:true}).click();await heading('Admissions').waitFor();
   assert.equal(await page.locator('.ad-lane').count(),6);
   assert.equal(await page.locator('.ad-lane').evaluateAll(x=>new Set(x.map(e=>e.getBoundingClientRect().top)).size),width>=1440?1:6);
   await verifyLayout();await save('board');
   await page.getByRole('link',{name:'Admissions guide',exact:true}).click();
   await heading('Admissions guide').waitFor();
   await page.getByText(/Edits stay in this browser tab after a refresh/).waitFor();
   await page.getByRole('link',{name:'Back to Admissions'}).click();await heading('Admissions').waitFor();
   await heading('Filter by stage').waitFor();
   assert.equal(await button('All stages').getAttribute('aria-pressed'),'true');
   await button('New enquiries').click();
   assert.equal(await button('New enquiries').getAttribute('aria-pressed'),'true');
   assert.equal(await button('All stages').getAttribute('aria-pressed'),'false');assert.equal(await page.locator('.ad-lane .ad-card').count(),1);
   if(width>=600) await button('New enquiries').hover();
   const palette=await button('New enquiries').evaluate(e=>{
    const css=getComputedStyle(e),theme=getComputedStyle(document.documentElement);
    const rgb=value=>(value.match(/[0-9.]+/g)||[]).slice(0,3).map(Number);
    const lum=value=>rgb(value).map(n=>n/255).map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0);
    const ref=document.createElement('span');ref.style.color=theme.getPropertyValue('--ink');document.body.append(ref);
    const expected=getComputedStyle(ref).color;ref.remove();
    const levels=[lum(css.color),lum(css.backgroundColor)].sort((a,b)=>b-a);
    return {bg:css.backgroundColor,expected,contrast:(levels[0]+.05)/(levels[1]+.05)};
   });
   assert.equal(palette.bg,palette.expected,`Selected ${width}px ${colorScheme} filter must retain its fill while pointed at`);
   assert.ok(palette.contrast>=4.5,`Selected filter text contrast must meet 4.5:1, got ${palette.contrast}`);
   await verifyLayout();await save('selected-filter');
   await page.getByRole('link',{name:'Open Merrin'}).click();
   await button('Edit details').click();
   await page.getByLabel('First name').fill('  ');await button('Save details').click();
   await page.getByRole('alert').filter({hasText:'Enter both names'}).waitFor();
   await page.getByLabel('First name').fill('Merrinella');
   await page.getByLabel('Family name').fill('Cinderfern');
   await page.getByLabel('Age group').selectOption('3–4 years');
   await page.getByLabel('Class group').selectOption('Kindergarten group 3');
   assert.equal(await page.getByRole('alert').filter({hasText:'Enter both names'}).count(),0);
   await verifyLayout();await save('edit');
   await button('Save details').click();await heading('Merrinella Cinderfern').waitFor();
   await page.getByRole('status').filter({hasText:'Details saved in this tab only.'}).waitFor();
   await page.reload();await heading('Merrinella Cinderfern').waitFor();
   await page.getByText('3–4 years · Kindergarten group 3 · Kingston',{exact:true}).waitFor();
   const separate=await ctx.newPage();await separate.goto(canonical+'/explore/admissions/?application=ADM-101');
   await separate.getByRole('heading',{name:'Merrin Marshlark',exact:true}).waitFor();await separate.close();
   assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),[]);
   await page.getByRole('link',{name:'Lumi Marshlark'}).click();await heading('Lumi Marshlark').waitFor();
   await button('Preview Trial invitation').click();await heading('Message preview').waitFor();
   assert.equal(await page.locator('#ad-review-title').evaluate(el=>el===document.activeElement),true);
   assert.match(await page.locator('.ad-review').innerText(),/11:20am to midday/);await verifyLayout();await save('trial');
   await button('Cancel').click();assert.equal(await button('Preview Trial invitation').evaluate(el=>el===document.activeElement),true);
   await action('Preview Trial invitation');await action('Record trial attended');await action('Preview Offer of a place');
   await button('Preview Terms and conditions').click();await heading('Message preview').waitFor();await save('terms');await button('Record in this example').click();
   assert.equal(await button('Record Finance handoff').count(),0);await action('Record signed terms');
   assert.equal(await button('Record enrolment').count(),0);await action('Record Finance handoff');await action('Record Finance clearance');await action('Record enrolment');
   await page.getByRole('link',{name:'Merrinella Cinderfern'}).click();await page.locator('.ad-stage').getByText('New enquiry',{exact:true}).waitFor();
   await page.getByRole('link',{name:'Back to applications'}).click();await button('Closed').click();
   assert.equal(await page.locator('.ad-lane .ad-card').count(),1);await page.getByText('Enrolled',{exact:true}).waitFor();
   await page.reload();await heading('Admissions').waitFor();assert.equal(await page.getByText('Enrolled',{exact:true}).count(),0);
   if(width===390&&!hosted){
    await page.goto('https://colourstrings-portal.pages.dev/explore/admissions/');await page.getByRole('alert').waitFor();
    runtime=true;await page.goto(canonical+'/explore/admissions/');await page.getByRole('alert').waitFor();
    runtime=false;badMarker=true;await page.goto(canonical+'/explore/admissions/');await page.getByRole('alert').waitFor();
   }
   assert.deepEqual(bad,[]);assert.deepEqual(errors,[]);await ctx.close();console.log(`PASS ${width} ${colorScheme}: board, sizing, distinct siblings, tab-only edits, previews, transitions, no external writes`);
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
