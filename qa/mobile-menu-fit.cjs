// Menus keep every destination on one page, without an internal scroll box.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const origin = 'https://colourstrings-portal-staging.pages.dev';
const root = path.resolve(process.env.PORTAL_CANDIDATE || 'deploy');
const mime = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg'};
const shots = process.env.MENU_FIT_SHOTS;
function attach(context) {
  return context.route('**/*',route => {
    const req = route.request(), url = new URL(req.url());
    if (req.method() !== 'GET' || url.origin !== origin) return route.abort();
    let name = url.pathname;
    if (name.endsWith('/')) name += 'index.html';
    else if (name.startsWith('/guide/') && !path.extname(name)) name += '.html';
    const file = path.resolve(root,url.pathname==='/explore/staff/people' || url.pathname==='/explore/staff/people/' ? './explore/staff/index.html' : `.${name}`);
    if (!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()) return route.fulfill({status:404});
    return route.fulfill({path:file,contentType:mime[path.extname(file)] || 'application/octet-stream'});
  });
}
async function geometry(menu, name) {
  const issues = await menu.evaluate(panel => {
    const problems = [], box = panel.getBoundingClientRect();
    const viewport = window.visualViewport;
    const pageMode = panel.classList.contains('menu-document');
    if ((!pageMode && (box.top < -1 || box.bottom > (viewport?.height ?? innerHeight)+1)) || box.left < -1 || box.right > innerWidth+1) problems.push({panel:box.toJSON()});
    for (const node of [panel,...panel.querySelectorAll('nav,ul')]) {
      if (node.scrollHeight > node.clientHeight+1 || node.scrollWidth > node.clientWidth+1 || node.scrollTop > 0) problems.push({tag:node.tagName,scroll:[node.scrollWidth,node.scrollHeight],client:[node.clientWidth,node.clientHeight]});
    }
    for (const item of panel.querySelectorAll('button,a[href]')) {
      if (!item.getClientRects().length) continue;
      const r = item.getBoundingClientRect();
      if (r.height<44-.25 || r.width<44-.25 || r.top<box.top-1 || r.bottom>box.bottom+1 || r.left<box.left-1 || r.right>box.right+1 || item.scrollWidth>item.clientWidth+1 || item.scrollHeight>item.clientHeight+1) problems.push({item:item.textContent.trim(),r:r.toJSON()});
      for (const label of item.querySelectorAll(':scope > span,.hd-lbl small')) {
        if (!label.getClientRects().length) continue;
        const b = label.getBoundingClientRect();
        if (b.top < r.top-1 || b.bottom > r.bottom+1) problems.push({label:label.textContent.trim(),bounds:b.toJSON(),control:r.toJSON()});
      }
    }
    return problems;
  });
  assert.deepEqual(issues,[],name);
}
async function swipe(page,menu) {
  const initial = await page.evaluate(()=>scrollY);
  const box = await menu.boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const x = Math.floor(box.x+box.width/2), y = Math.floor(Math.min(box.y+box.height-10,page.viewportSize().height-10));
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for (let delta = 12; delta <= 96; delta += 12) {
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-delta}]});
    await page.waitForTimeout(18);
  }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await cdp.detach();
  assert(await page.evaluate(()=>scrollY)>initial,'swiping moved the menu document');
  assert.equal(await menu.evaluate(el=>el.scrollTop),0,'the menu has no internal scroll position');
}
async function inspect(page,menu,selector,name,expectDocument=false,shot=false) {
  await menu.waitFor();
  await geometry(menu,name);
  assert.equal(await menu.locator('[data-menu-other-page],.menu-fit-pager').count(),0,`${name}: no paging`);
  const items = menu.locator(selector);
  const visible = items.locator('visible=true');
  assert(await visible.count() > 0,name);
  if (!name.includes('-account-')) assert.equal(await visible.count(),await items.count(),`${name}: every destination is shown`);
  const documentMode = await menu.evaluate(el=>el.classList.contains('menu-document'));
  if (expectDocument) assert(documentMode,`${name}: tall menus use the document`);
  if (name.includes('-switch-')) {
    const close = menu.getByRole('menuitem',{name:'Close account switcher'});
    const box = await close.boundingBox();
    assert(box && box.width >= 44 && box.height >= 44,name);
    assert.equal(await close.textContent(),'');
    assert.equal(await close.locator('svg[aria-hidden=true]').count(),1);
  }
  if (shot && shots) await page.screenshot({path:path.join(shots,`${name}-top.png`)});
  if (documentMode) {
    const last = visible.last();
    await swipe(page,menu);
    await last.scrollIntoViewIfNeeded();
    const box = await last.boundingBox();
    assert(box.y >= 0 && box.y + box.height <= page.viewportSize().height+1,`${name}: last item is reachable`);
    await geometry(menu,name);
    if (shot && shots) await page.screenshot({path:path.join(shots,`${name}-end.png`)});
    await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  }
}
(async()=>{
  const browser = await chromium.launch();
  if (shots) fs.mkdirSync(shots,{recursive:true});
  try {
    const settings = [[320,568,100],[320,568,200],[390,844,100],[390,844,200],[568,320,200],[568,235,200],[932,430,200]];
    for (const [w,h,scale] of settings.filter(([w,h])=>!process.env.MENU_FIT_ONLY || `${w}x${h}`===process.env.MENU_FIT_ONLY)) for (const theme of ['light','dark']) {
      const tag = `${w}-${scale}-${theme}${h===235?'-short':''}`;
      const ctx = await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,colorScheme:theme,serviceWorkers:'block'});
      await attach(ctx);
      if (scale === 200) await ctx.addInitScript(() => {
        const apply = () => {if(!document.documentElement)return false;document.documentElement.style.fontSize='200%';return true;};
        if (!apply()) { const watch = new MutationObserver(()=>{if (apply()) watch.disconnect();});watch.observe(document,{childList:true,subtree:true}); }
      });
      const p = await ctx.newPage(); p.setDefaultTimeout(4000);
      try {
        for (const [role,route] of [['Finance','/explore/finance/'],['Office','/explore/staff/?role=office'],['Teacher','/explore/staff/?role=teacher'],['Parent','/explore/parents/'],['Admissions','/explore/admissions/'],['Guide','/guide/getting-started']]) {
          if (w>h && !['Finance','Office','Teacher','Guide'].includes(role)) continue;
          if (h<260 && !['Teacher','Office'].includes(role)) continue;
          const res = await p.goto(origin+route); assert.equal(res.status(),200);
          const toggle = p.getByRole('button',{name:'Menu',exact:true});
          const menu = p.getByRole('dialog',{name:'Menu',exact:true});
          await toggle.tap();
          await inspect(p,menu,'nav a',`${role}-menu-${tag}`,role==='Finance'&&w===320&&scale===200,[320,932].includes(w)&&scale===200&&theme==='dark'&&['Finance','Guide'].includes(role));
          await p.keyboard.press('Escape'); await menu.waitFor({state:'hidden'});
          await p.waitForFunction(el=>document.activeElement===el,await toggle.elementHandle());
          if (role === 'Office' && w === 390 && scale === 100 && theme === 'dark') {
            // The destination region keeps keyboard focus without a panel outline.
            await toggle.press('Enter');
            await menu.getByRole('link',{name:'People',exact:true}).press('Enter');
            await p.getByRole('heading',{name:'People and roles',exact:true}).waitFor();
            const content = p.locator('.content[tabindex="-1"]');
            await p.waitForFunction(el=>document.activeElement===el,await content.elementHandle());
            assert.equal(await content.evaluate(el=>getComputedStyle(el).outlineStyle),'none');
            await p.keyboard.press('Tab');
            const add = p.getByRole('button',{name:'Add pupil',exact:true});
            assert.ok(await add.evaluate(el=>document.activeElement===el && getComputedStyle(el).outlineStyle==='solid'));
            await p.goto(origin+route);
          }
          if (role==='Guide') continue;
          await p.locator('.hd-avatar').tap();
          const account = p.locator('.hd-menu[role="menu"]');
          await inspect(p,account,'.hd-item',`${role}-account-${tag}`);
          await account.getByRole('menuitem',{name:'Switch view',exact:true}).tap();
          await inspect(p,account,'.hd-item:not(.hd-back)',`${role}-switch-${tag}`,h<=568&&['Teacher','Office'].includes(role),role==='Teacher'&&[320,568].includes(w)&&scale===200&&theme==='dark');
          await account.getByRole('menuitem',{name:'Back',exact:true}).tap();
          const switchView = account.getByRole('menuitem',{name:'Switch view',exact:true});
          await switchView.waitFor();
          assert(await switchView.evaluate(el => document.activeElement===el),'Back steps up to the open account menu');
          await switchView.tap();
          await account.getByRole('menuitem',{name:'Close account switcher'}).tap();
          await account.waitFor({state:'hidden'});
          const avatar = p.locator('.hd-avatar');
          await p.waitForFunction(el => document.activeElement===el,await avatar.elementHandle());
          await avatar.tap(); await switchView.tap();
          await p.keyboard.press('Escape'); await account.waitFor({state:'hidden'});
          await p.waitForFunction(el => document.activeElement===el,await avatar.elementHandle());
          if (role === 'Teacher' && w === 320 && scale === 200) {
            const before = await p.evaluate(()=>{scrollTo(0,140);return scrollY;});
            assert(before>0,'fixture page can scroll');
            await avatar.evaluate(el=>el.click()); await switchView.evaluate(el=>el.click());
            await account.locator('.hd-item:visible').last().scrollIntoViewIfNeeded();
            await p.keyboard.press('Escape'); await account.waitFor({state:'hidden'});
            assert.equal(await p.evaluate(()=>scrollY),before,'closing a scrolled switcher restores the original page position');
          }
        }
        console.log(`PASS ${w}×${h}/${scale}%/${theme}: Portal role navigation, Guide, account menus and all switcher items`);
      } finally { await ctx.close(); }
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
