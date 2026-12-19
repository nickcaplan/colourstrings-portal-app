import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import http from 'node:http';
import {chromium} from 'playwright';

const root=fileURLToPath(new URL('../',import.meta.url));
const out=process.env.GUIDE_REFLOW_SHOTS;
const mime={'.html':'text/html','.css':'text/css','.js':'application/javascript','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'};
const server=http.createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost');
    if(!url.pathname.startsWith('/guide/'))throw new Error('Unknown fixture route');
    let name=url.pathname.slice(7)||'index.html';
    if(/^[a-z0-9-]+$/.test(name))name+='.html';
    if(!/^(?:[a-z0-9-]+\.html|assets\/(?:shots\/(?:current\/)?)?[a-z0-9-]+\.(?:css|js|jpg|png|webp))$/.test(name))throw new Error('Unknown fixture file');
    const bytes=await fs.readFile(path.join(root,name));
    res.writeHead(200,{'Content-Type':mime[path.extname(name)],'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; frame-src 'none'; form-action 'none'"}).end(bytes);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}/guide/`;
const local=(file='')=>new URL(file,base).href;
const boxes=page=>page.evaluate(()=>{
  const search=document.querySelector('#nav-search'), style=getComputedStyle(search);
  const canvas=document.createElement('canvas').getContext('2d');
  canvas.font=`${style.fontSize} ${style.fontFamily}`;
  const rect=q=>{
    const {top,right,bottom,left,width,height}=document.querySelector(q).getBoundingClientRect();
    return {top,right,bottom,left,width,height};
  };
  const size=q=>parseFloat(getComputedStyle(document.querySelector(q)).fontSize);
  return {body:size('body'), prose:size('#family-balances + p'), step:size('.steps li'), footer:size('.page-footer'),
    width:document.documentElement.scrollWidth, viewport:innerWidth,
    placeholder:canvas.measureText(search.placeholder).width,
    textWidth:search.getBoundingClientRect().width-parseFloat(style.paddingInlineStart)-parseFloat(style.paddingInlineEnd)-parseFloat(style.borderInlineStartWidth)-parseFloat(style.borderInlineEndWidth),
    clearAllowance:parseFloat(style.fontSize)*.7,
    inputs: ['#nav-toggle','#theme-toggle','#nav-search'].map(rect),
    header:rect('.topbar'), search:rect('#nav-search'), theme:rect('#theme-toggle'), chapter:rect('#family-balances'),
    wrapped:document.querySelector('.topbar').classList.contains('search-wrap')};
});
const snap=async(p,name)=>{if(out){await fs.mkdir(out,{recursive:true});await p.screenshot({path:path.join(out,name+'.png')});}};
const initScale=async(context,scale)=>{if(scale===200)await context.addInitScript(()=>{
  const resize=()=>{if(!document.documentElement)return false;document.documentElement.style.fontSize='200%';return true;};
  if(!resize()){const mo=new MutationObserver(()=>{if(resize())mo.disconnect();});mo.observe(document,{childList:true});}
});};
const verify=async(p,w,scale,theme,kind="")=>{
  await p.goto(local('office-finance#family-balances'));
  await p.locator('#family-balances').waitFor();
  await p.waitForFunction(()=>document.querySelector('#family-balances').getBoundingClientRect().top >= document.querySelector('.topbar').getBoundingClientRect().bottom+10);
  const b=await boxes(p);
  assert.equal(b.width,w);assert.equal(b.viewport,w);assert.equal(b.body,16*scale/100);
  assert.equal(b.prose,b.body);assert.equal(b.step,b.body);assert.ok(Math.abs(b.footer-13.6*scale/100)<.02);
  assert.ok(b.textWidth>=b.placeholder+b.clearAllowance,`Placeholder or native clear affordance does not fit: ${w} ${scale} ${JSON.stringify(b)}`);
  assert.ok(b.inputs.filter(x=>x.width>0).every(x=>x.width>=44&&x.height>=44));
  assert.ok(b.chapter.top>=b.header.bottom+10&&b.chapter.top<b.header.bottom+30,`Unexpected chapter offset ${w}/${scale}: ${b.chapter.top}/${b.header.bottom}`);
  if(w<=390){assert.ok(b.wrapped);assert.ok(b.search.top>b.theme.bottom && b.search.width>=w-25);}
  else{assert.ok(!b.wrapped);assert.ok(b.theme.left>b.search.right);}
  assert.equal(await p.locator('html').getAttribute('data-theme'),theme);
  await snap(p,`finance-${w}-${theme}-${scale}${kind}`);
  const figure=p.locator('.guide-shot').first(), toggles=figure.locator('[data-shot-view]');
  for(const v of ['mobile','desktop']){
    const btn=toggles.filter({hasText:v==='mobile'?'Mobile':'Desktop'});
    const rect=await btn.boundingBox();assert.ok(rect.width>=44&&rect.height>=44);
    await btn.click();assert.equal(await btn.getAttribute('aria-pressed'),'true');
    const active=figure.locator(`.shot-${v} img:visible`);assert.equal(await active.count(),1);
    await active.evaluate(i=>i.decode());
    assert.match(await active.getAttribute('src'),new RegExp(`${v}-${theme}\\.webp$`));
  }
  if(out&&w===390&&scale===200){
    await p.locator('main h2').first().evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
    await snap(p,`finance-steps-${theme}`);
    await p.locator('.page-footer').evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
    await snap(p,`finance-footer-${theme}`);
  }
  await p.locator('#theme-toggle').click();
  const switched=await boxes(p);
  assert.deepEqual(switched.search,b.search,'Theme changes must not move the search');
  assert.deepEqual(switched.theme,b.theme,'Theme changes must not resize or move the theme control');
  await p.reload();
  assert.equal(await p.locator('html').getAttribute('data-theme'),theme==='light'?'dark':'light');
  await p.locator('#theme-toggle').click();
  await p.goto(local());
  assert.equal(await p.locator('html').getAttribute('data-theme'),theme);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);
  assert.equal(await p.locator('main h2').first().textContent(),'Pick who you are');
  assert.equal(await p.locator('.status').count(),0);
  await snap(p,`welcome-top-${w}-${theme}-${scale}${kind}`);
  const cards=p.locator('.cards .card');assert.ok(await cards.count()>1);
  await cards.first().scrollIntoViewIfNeeded();
  await snap(p,`welcome-${w}-${theme}-${scale}${kind}`);
  console.log(`Text reflow ${w}/${scale}/${theme}: prose ${b.prose}, step ${b.step}, footer ${b.footer}, field ${Math.round(b.textWidth)}px, header ${Math.round(b.header.height)}px.`);
};
let browser;
let profile;
try{
  browser=await chromium.launch();
  for(const w of [320,390,1280,1440])for(const scale of [100,200])for(const theme of ['light','dark']){
    const c=await browser.newContext({viewport:{width:w,height:w===320?568:w===390?744:900},colorScheme:theme,hasTouch:w<700,serviceWorkers:'block'});
    await initScale(c,scale);await verify(await c.newPage(),w,scale,theme);await c.close();
  }
  // Gate the selected image response to replay a real first visit before any bytes arrive.
  for (const [width,height,layout,theme] of [[320,568,'mobile','dark'],[390,744,'mobile','dark'],[1280,900,'desktop','light']]) {
    const cold=await browser.newContext({viewport:{width,height},colorScheme:theme,hasTouch:layout==='mobile'});
    const page=await cold.newPage();
    let release;
    const waitForRelease=new Promise(r=>{release=r;});
    const capture=`teacher-register--${layout}-${theme}.webp`;
    try {
      await page.route(`**/${capture}`,async route=>{await waitForRelease;await route.continue();});
      const waitForRequest=page.waitForRequest(`**/${capture}`,{timeout:5000});
      await page.goto(local('teacher-register'),{waitUntil:'domcontentloaded'});
      const figure=page.locator('.guide-shot').first();
      const image=figure.locator(`.shot-${layout} img.shot-${theme}`);
      await image.waitFor({state:'visible'});
      await figure.evaluate(el=>window.scrollBy({top:el.getBoundingClientRect().top-document.querySelector('.topbar').getBoundingClientRect().bottom-12,behavior:'instant'}));
      await waitForRequest;
      const before=await image.evaluate(el=>({height:el.getBoundingClientRect().height,y:el.getBoundingClientRect().top,natural:el.naturalWidth}));
      const nextBefore=await figure.evaluate(el=>el.nextElementSibling.getBoundingClientRect().top);
      assert.ok(before.height>100&&before.natural===0,`The first ${capture} image must reserve its height before decoding`);
      await snap(page,`register-cold-before-${width}-${theme}`);
      release();
      await image.evaluate(el=>el.decode());
      const after=await image.evaluate(el=>({height:el.getBoundingClientRect().height,y:el.getBoundingClientRect().top,natural:el.naturalWidth,
        attrs:[Number(el.getAttribute('width')),Number(el.getAttribute('height'))],intrinsic:[el.naturalWidth,el.naturalHeight]}));
      const nextAfter=await figure.evaluate(el=>el.nextElementSibling.getBoundingClientRect().top);
      assert.deepEqual(after.attrs,after.intrinsic);
      assert.ok(Math.abs(after.height-before.height)<=1&&Math.abs(after.y-before.y)<=1&&Math.abs(nextBefore-nextAfter)<=1,
        `Image decode moved the ${capture} frame or following content`);
      await snap(page,`register-cold-after-${width}-${theme}`);
      console.log(`Cold ${width}/${theme}: ${capture} reserved ${before.height.toFixed(1)}px before loading; ${after.height.toFixed(1)}px after decode.`);
    } finally {release();await cold.close();}
  }
  const c=await browser.newContext({viewport:{width:820,height:320},isMobile:true,hasTouch:true});
  const p=await c.newPage();
  const query=p.getByRole('combobox',{name:'Search the guide'}), theme=p.locator('#theme-toggle'), menu=p.locator('#nav-toggle');
  await p.goto(local());
  await theme.focus();await p.keyboard.press('Shift+Tab');assert.ok(await query.evaluate(el=>el===document.activeElement));
  await query.fill('register');await query.press('ArrowDown');
  await p.evaluate(()=>window.originalField=document.querySelector('#nav-search'));
  await p.setViewportSize({width:320,height:280});
  await p.waitForFunction(()=>document.querySelector('.topbar').classList.contains('search-wrap'));
  assert.ok(await query.evaluate(el=>el===window.originalField&&el===document.activeElement&&el.value==='register'));
  await query.press('Shift+Tab');assert.ok(await theme.evaluate(el=>el===document.activeElement));
  await theme.press('Tab');assert.ok(await query.evaluate(el=>el===document.activeElement));
  await p.addStyleTag({content:'html {font-size:200%!important}'});
  await query.fill('office');
  const options=p.getByRole('option'), popup=p.getByRole('listbox',{name:'Matching pages'});
  await popup.waitFor();
  const geometry=await popup.evaluate(el=>({box:el.getBoundingClientRect().toJSON(),header:document.querySelector('.topbar').getBoundingClientRect().bottom,scroll:el.scrollHeight>el.clientHeight}));
  assert.ok(geometry.scroll&&geometry.box.top>=geometry.header-1&&geometry.box.bottom<=280);
  const pointer=await c.newCDPSession(p), x=Math.floor(geometry.box.left+30), y=Math.floor(geometry.box.bottom-12);
  await pointer.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let delta=5;delta<100;delta+=15){
    await pointer.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-delta}]});
    await p.waitForTimeout(18);
  }
  await pointer.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await p.waitForFunction(()=>document.querySelector('#search-suggestions').scrollTop>0,{},{timeout:4000});
  assert.equal(p.url(),local());
  for(let i=0;i<await options.count();i++)await query.press('ArrowDown');
  const selected=options.last();
  assert.equal(await selected.getAttribute('aria-selected'),'true');
  assert.equal(await query.getAttribute('aria-activedescendant'),await selected.getAttribute('id'));
  const fullyVisible=el=>{
    const popup=el.parentElement, box=popup.getBoundingClientRect();
    const top=box.top+popup.clientTop, bottom=top+popup.clientHeight;
    return [el,...el.children].every(node=>{const r=node.getBoundingClientRect();return r.top>=top-1&&r.bottom<=bottom+1;});
  };
  assert.ok(await selected.evaluate(fullyVisible));
  await snap(p,'open-popup-320-200');
  const results=await p.evaluate(()=>window.GUIDE_INDEX.map(({title})=>title));
  const seen=new Map();
  for(const term of ['in','office','re','parents','staff','report',...results]){
    await query.fill(term);
    const count=await options.count();
    assert.ok(count,`No short popup results for ${term}`);
    for(let index=0;index<count;index++){
      await query.press('ArrowDown');
      const option=options.nth(index), title=await option.locator('.sug-title').textContent();
      const data=await option.evaluate(el=>[el.offsetHeight,el.parentElement.clientHeight]);
      assert.equal(await option.getAttribute('aria-selected'),'true');
      assert.deepEqual(await option.evaluate(el=>[...el.children].map(span=>parseFloat(getComputedStyle(span).fontSize))),[32,26.24]);
      assert.ok(await option.evaluate(fullyVisible),`Clipped selected row for ${term}, ${title}: ${data}`);
      seen.set(title,data);
      if(term==='in'&&index===2){
        assert.equal(title,'Home and reporting an absence');
        assert.equal(await option.locator('.sug-section').textContent(),'For parents');
        await snap(p,'open-popup-in-third-320-200');
      }
    }
    await query.press('ArrowUp');
    if(count>1)assert.ok(await options.nth(count-2).evaluate(fullyVisible));
  }
  assert.ok(results.every(title=>seen.has(title)));
  console.log(`Short 320×280 at 200%: all ${seen.size} indexed results fully visible when selected, including title and category; tallest ${Math.max(...Array.from(seen.values(),row=>row[0]))}px.`);

  await query.press('Escape');assert.equal(await popup.isVisible(),false);
  assert.equal(await query.evaluate(el=>el===document.activeElement),true);
  await query.fill('');await menu.tap();
  const side=p.getByRole('navigation',{name:'Guide sections'});assert.ok(await side.isVisible());
  assert.ok(await side.evaluate(el=>el.getBoundingClientRect().top>=document.querySelector('.topbar').getBoundingClientRect().bottom-1&&el.scrollHeight>el.clientHeight));
  await snap(p,'open-menu-320-200');
  await side.locator('a').first().focus();await p.keyboard.press('Escape');assert.ok(await menu.evaluate(el=>el===document.activeElement));
  const live=await c.newPage();
  await live.setViewportSize({width:320,height:568});
  await live.goto(local());
  await live.addStyleTag({content:'html {font-size:200%!important}'});
  const liveInput=live.getByRole('combobox',{name:'Search the guide'});
  const liveSelected=live.getByRole('option',{name:'Home and reporting an absence For parents'});
  await liveInput.fill('in');
  for(let i=0;i<3;i++)await liveInput.press('ArrowDown');
  const node=await liveSelected.elementHandle();
  const field=await liveInput.elementHandle();
  await liveInput.evaluate(el=>el.setSelectionRange(0,1));
  const verifyActive=async()=>{
    assert.ok(await node.evaluate(fullyVisible));
    assert.ok(await node.evaluate(el=>el.isConnected && el.getAttribute('aria-selected')==='true'));
    assert.ok(await field.evaluate(el=>el===document.activeElement && el.value==='in' && el.selectionStart===0 && el.selectionEnd===1 && el.getAttribute('aria-activedescendant')==='sug-2'));
  };
  await verifyActive();
  for(const height of [280,568,280]){
    await live.setViewportSize({width:320,height});
    await live.waitForFunction(({height})=>{
      const popup=document.querySelector('#search-suggestions'), row=popup.querySelector('[aria-selected="true"]');
      const box=popup.getBoundingClientRect(), b=row?.getBoundingClientRect();
      return innerHeight===height && popup.classList.contains('short')===(height===280) && b && b.top>=box.top && b.bottom<=box.bottom;
    },{height});
    await verifyActive();
    await snap(live,`open-popup-after-live-resize-320x${height}-200`);
  }
  await liveInput.press('Enter');
  await live.waitForURL(local('parent-home.html'));
  console.log('Live 320px popup shrink/enlarge preserves the visible selection, the input caret and the Enter destination.');
  const anchorPage=await c.newPage();
  await anchorPage.setViewportSize({width:390,height:744});
  await anchorPage.goto(local('office-finance#family-balances'));
  await anchorPage.addStyleTag({content:'html {font-size:200%!important}'});
  await anchorPage.waitForFunction(()=>{
    const h=document.querySelector('.topbar').getBoundingClientRect();
    const a=document.querySelector('#family-balances').getBoundingClientRect();
    return h.height>=125 && a.top>=h.bottom+10 && a.top<h.bottom+30;
  },{},{timeout:4000});
  await c.close();
  profile=await fs.mkdtemp(path.join(os.tmpdir(),'guide-font-'));
  const extension=path.join(profile,'zoom-extension');
  await fs.mkdir(extension);
  await fs.writeFile(path.join(extension,'manifest.json'),JSON.stringify({
    name:'Guide native page zoom test',version:'1.0',manifest_version:3,
    host_permissions:['http://127.0.0.1/*'],background:{service_worker:'zoom.js'}
  }));
  await fs.writeFile(path.join(extension,'zoom.js'),"chrome.runtime.onInstalled.addListener(() => {});\n");
  const native=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,
    viewport:{width:320,height:568},colorScheme:'light',
    args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});
  try{
    const page=native.pages()[0];
    await page.goto('chrome://settings/fonts');
    const slider=page.getByRole('slider',{name:'Font size',exact:true});
    await slider.waitFor();
    for(let i=0;i<25 && Number(await slider.getAttribute('aria-valuenow'))<32;i++)await slider.press('ArrowRight');
    assert.equal(await slider.getAttribute('aria-valuenow'),'32');
    await verify(page,320,200,'light','-native');
    assert.equal(await page.evaluate(()=>document.documentElement.style.fontSize),'');
    console.log('Chromium native Default font size 32px passed without injected root CSS.');
    await page.goto('chrome://settings/fonts');
    for(let i=0;i<25&&Number(await slider.getAttribute('aria-valuenow'))>16;i++)await slider.press('ArrowLeft');
    assert.equal(await slider.getAttribute('aria-valuenow'),'16');
    await page.setViewportSize({width:1000,height:850});
    const anchorURL=local('office-finance#family-balances');
    await page.goto(anchorURL);
    const worker=native.serviceWorkers()[0]||await native.waitForEvent('serviceworker');
    const zoom=async factor=>{
      assert.equal(await worker.evaluate(async({url,factor})=>{
        const tab=(await chrome.tabs.query({url:'http://127.0.0.1/*'})).find(({url:current})=>current===url);
        await chrome.tabs.setZoom(tab.id,factor);
        return chrome.tabs.getZoom(tab.id);
      },{url:anchorURL,factor}),factor);
      await page.waitForFunction(f=>devicePixelRatio===f && Math.abs(innerWidth-1000/f)<=1,factor);
    };
    const gap=(limits)=>{
      const header=document.querySelector('.topbar').getBoundingClientRect();
      const anchor=document.querySelector('#family-balances').getBoundingClientRect();
      const value=anchor.top-header.bottom;
      return limits ? value>=limits[0] && value<=limits[1] : value;
    };
    const pinned=()=>page.waitForFunction(gap,[10,23],{timeout:5000});
    const observeChapterInputs=()=>page.evaluate(()=>{
      // Count author-initiated chapter scrolling, not Chromium's own viewport
      // compensation during native zoom, which differs across launch profiles.
      window.chapterProbe={alignment:0,windowScroll:0,wheel:0};
      const original=Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView=function(...args){
        if(this.id==='family-balances')window.chapterProbe.alignment++;
        return original.apply(this,args);
      };
      for(const method of ['scroll','scrollTo','scrollBy']){
        const scroll=window[method];
        window[method]=function(...args){window.chapterProbe.windowScroll++;return scroll.apply(window,args);};
      }
      window.addEventListener('wheel',e=>{if(e.isTrusted&&e.deltaY!==0)window.chapterProbe.wheel++;},{passive:true});
    });
    const settled=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await pinned();
    await observeChapterInputs();
    await snap(page,'anchor-native-100-before-zoom');
    await zoom(2);await pinned();await settled();
    assert.ok(await page.evaluate(()=>window.chapterProbe.alignment>0),'Pinned native zoom must invoke Guide chapter alignment');
    await snap(page,'anchor-native-200-live-zoom');
    await page.reload();await pinned();
    await snap(page,'anchor-native-200-fresh-load');
    await zoom(1);await pinned();
    // A height-only change does not realign a chapter. Programmatically move it
    // here without setting the user-input opt-out, so an accidental repin is caught.
    await page.evaluate(()=>window.scrollBy(0,350));
    await page.setViewportSize({width:1000,height:640});
    await page.waitForFunction(()=>innerHeight===640);
    assert.ok(await page.evaluate(gap)<-150);
    await page.reload();await pinned();
    const chapterSearch=page.getByRole('combobox',{name:'Search the guide'});
    await chapterSearch.fill('in');
    await observeChapterInputs();
    await zoom(2);await settled();
    assert.deepEqual(await page.evaluate(()=>window.chapterProbe),{alignment:0,windowScroll:0,wheel:0},'Guide must not scroll the chapter while search is active');
    assert.ok(await chapterSearch.evaluate(el=>el===document.activeElement&&el.value==='in'));
    await zoom(1);
    await page.setViewportSize({width:1000,height:850});
    await page.reload();await pinned();await settled();
    await observeChapterInputs();
    const wheelStart=await page.evaluate(()=>{
      const heading=document.querySelector('#family-balances').getBoundingClientRect();
      const x=heading.left+heading.width/2, y=heading.top+heading.height/2;
      if(!document.elementFromPoint(x,y)?.closest('main'))throw new Error('Wheel target is not the Guide article');
      return {x,y,scrollY};
    });
    await page.mouse.move(wheelStart.x,wheelStart.y);
    // Browser/runner wheel displacement can be quantized or animated. Require
    // trusted input and actual article movement, not an arbitrary pixel count.
    let observedWheel;
    for(let attempt=0;attempt<4;attempt++){
      await page.mouse.wheel(0,300);
      await settled();
      observedWheel=await page.evaluate(()=>({wheel:window.chapterProbe.wheel,scrollY}));
      if(observedWheel.wheel>0 && observedWheel.scrollY>wheelStart.scrollY+1)break;
    }
    await page.waitForFunction(y=>window.chapterProbe.wheel>0&&window.scrollY>y+1,wheelStart.scrollY,{timeout:3000});
    await zoom(2);await settled();
    const afterWheel=await page.evaluate(()=>window.chapterProbe);
    assert.ok(afterWheel.wheel>0);
    assert.equal(afterWheel.alignment,0,'Guide attempted to re-pin the chapter after trusted wheel scrolling');
    assert.equal(afterWheel.windowScroll,0,'Guide attempted to scroll the window after trusted wheel scrolling');
    console.log('Native Chrome page zoom preserved explicit anchors on live zoom and reload; height-only changes, active search and deliberate scrolling did not snap back.');

  } finally{await native.close();}
} finally {await browser?.close();await new Promise(r=>server.close(r));if(profile)await fs.rm(profile,{force:true,recursive:true});}
