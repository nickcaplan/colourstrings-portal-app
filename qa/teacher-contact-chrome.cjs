const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');const path=require('node:path');
const root=path.resolve(process.argv[2]||'deploy');const origin='https://colourstrings-portal-staging.pages.dev';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.jpg':'image/jpeg'};
(async()=>{const browser=await chromium.launch();try{
 for(const [width,colorScheme] of [[320,'dark'],[390,'light'],[390,'dark'],[1440,'light'],[1440,'dark']]) await Promise.all(['office','teacher','parent'].map(async role=>{
  const context=await browser.newContext({viewport:{width,height:850},isMobile:width<700,hasTouch:width<700,colorScheme,serviceWorkers:'block'});
  const denied=[];
  await context.route('**/*',r=>{const q=r.request(),u=new URL(q.url());if(u.origin!==origin||!['GET','HEAD'].includes(q.method())){denied.push(q.method());return r.abort();}const rel=u.pathname+(u.pathname.endsWith('/')?'index.html':'');let file=path.resolve(root,'.'+rel);if(!file.startsWith(root+path.sep))return r.fulfill({status:404});if(!fs.statSync(file,{throwIfNoEntry:false})?.isFile()&&/^\/explore\/(staff|parents)\//.test(rel))file=path.join(root,'explore',rel.split('/')[2],'index.html');return fs.statSync(file,{throwIfNoEntry:false})?.isFile()?r.fulfill({body:fs.readFileSync(file),contentType:mime[path.extname(file)]||'application/octet-stream'}):r.fulfill({status:404})});
  const p=await context.newPage();p.setDefaultTimeout(8000);
  await p.goto(`${origin}/explore/${role==='parent'?'parents':'staff'}/?role=${role}`);await p.locator('.hd-avatar').waitFor();
  const base=`${origin}/explore/staff/teacher-contacts/?from=${role}`;
  await p.goto(base);
  const menu=p.getByRole('button',{name:'Menu',exact:true}), search=p.getByRole('button',{name:'Search',exact:true}), account=p.getByRole('button',{name:'Switch view',exact:true});
  const chrome=async(label)=>{
    for(const control of [menu,search,account]){await control.waitFor();const box=await control.boundingBox();assert.ok(box.width>=44&&box.height>=44,`${role} ${width} ${label} hit target`)}
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${role} ${width} ${label} reflows`);
  };
  await chrome('directory');await menu.click();const dialog=p.locator('#portal-menu[open]');await dialog.waitFor();
  assert.ok(await dialog.getByRole('link',{name:role==='office'?'Registers':'Register',exact:true}).isVisible());
  assert.equal(await dialog.getByRole('link',{name:role==='office'?'Timetable':'People',exact:true}).count(),0);
  await dialog.getByRole('button',{name:'Close',exact:true}).click();await dialog.waitFor({state:'hidden'});
  await search.click();await p.locator('#portal-query').fill('Idris Bellmere');await p.getByRole('option',{name:'Idris Bellmere Teacher',exact:true}).click();
  await p.getByRole('heading',{name:'Idris Bellmere',exact:true}).waitFor();await chrome('details');
  if(role==='office')assert.ok(await p.getByRole('heading',{name:'Staff record',exact:true}).isVisible());else assert.equal(await p.getByRole('heading',{name:'Staff record',exact:true}).count(),0);
  await account.click();await p.getByRole('menuitem',{name:'Switch view',exact:true}).click();await p.getByRole('menuitem',{name:'Parent',exact:true}).waitFor();await p.getByRole('menuitem',{name:'Close account switcher',exact:true}).click();
  await p.goBack();await p.getByRole('heading',{name:'Teachers',exact:true}).waitFor();await chrome('directory Back');
  await p.getByRole('link',{name:/Idris Bellmere/}).click();await p.getByRole('heading',{name:'Idris Bellmere',exact:true}).waitFor();
  if(process.env.CONTACT_SHOTS && width>=390){fs.mkdirSync(process.env.CONTACT_SHOTS,{recursive:true});await p.screenshot({path:path.join(process.env.CONTACT_SHOTS,`${role}-details-${width}-${colorScheme}.png`)});}
  const compose=p.getByRole('button',{name:'Message teacher',exact:true});assert.equal(await compose.locator('.teacher-contact-cta-icon svg').count(),1);await compose.click();
  await chrome('composer');const subject=p.getByRole('textbox',{name:'Subject',exact:true});await subject.fill('Fictional draft');
  await menu.click();await dialog.waitFor();await dialog.getByRole('button',{name:colorScheme==='dark'?'Switch to light mode':'Switch to dark mode',exact:true}).click();
  assert.equal(await p.locator('html').getAttribute('data-theme'),colorScheme==='dark'?'light':'dark');
  await dialog.getByRole('button',{name:'Close',exact:true}).click();await dialog.waitFor({state:'hidden'});
  assert.equal(await subject.inputValue(),'Fictional draft');
  await p.locator('#teacher-contact-message').getByRole('button',{name:'Close',exact:true}).click();
  assert.equal(await p.getByText('Message saved.',{exact:true}).isVisible(),false);assert.deepEqual(denied,[]);
  console.log(`PASS ${role} ${width} ${colorScheme} directory / details / composer / Back / theme and draft`);await context.close();
 }));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
