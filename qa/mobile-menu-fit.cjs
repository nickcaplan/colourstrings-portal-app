// The phone menus expose every destination without scrolling, even at 200% text.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const origin = 'https://colourstrings-portal-staging.pages.dev';
const root = path.resolve(process.env.PORTAL_CANDIDATE || 'deploy');
const mime = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg'};
const shots = process.env.MENU_FIT_SHOTS;
const next = 'Next menu page', previous = 'Previous menu page';
function attach(context) {
  return context.route('**/*',route => {
    const req = route.request(), url = new URL(req.url());
    if (req.method() !== 'GET' || url.origin !== origin) return route.abort();
    let name = url.pathname;
    if (name.endsWith('/')) name += 'index.html';
    else if (name.startsWith('/guide/') && !path.extname(name)) name += '.html';
    const file = path.resolve(root,`.${name}`);
    if (!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()) return route.fulfill({status:404});
    return route.fulfill({path:file,contentType:mime[path.extname(file)] || 'application/octet-stream'});
  });
}
async function geometry(menu, name) {
  const issues = await menu.evaluate(panel => {
    const problems = [], box = panel.getBoundingClientRect();
    const viewport = window.visualViewport;
    if (box.top < -1 || box.bottom > (viewport?.height ?? innerHeight)+1 || box.left < -1 || box.right > innerWidth+1) problems.push({panel:box.toJSON()});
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
  assert.equal(await page.evaluate(()=>scrollY),initial,'touching a menu did not move the page behind it');
}
async function inspect(page,menu,selector,name,expectPaging=false,shot=false) {
  await menu.waitFor();
  const labels = loc => loc.evaluateAll(items => items.filter(item=>getComputedStyle(item).display!=='none'||item.hasAttribute('data-menu-other-page')).map(item => `${item.getAttribute('href') ?? item.getAttribute('data-act')} ${item.textContent.trim()}`));
  const all = await labels(menu.locator(selector));
  const observed = [];
  const forward = menu.getByRole('button',{name:next});
  const back = menu.getByRole('button',{name:previous});
  assert(all.length > 0,name);
  if (expectPaging) assert(await forward.isVisible(),`${name} needs pages`);
  const close = menu.getByRole('menuitem',{name:'Close account switcher'});
  const closeBounds = name.includes('-switch-') ? await close.boundingBox() : null;
  if (name.includes('-switch-')) {
    assert(closeBounds && closeBounds.width >= 44 && closeBounds.height >= 44,name);
    assert.equal(await close.textContent(),'');
    assert.equal(await close.locator('svg[aria-hidden=true]').count(),1);
  }
  let pagerBounds = null, pages = 0;
  for (;;) {
    await geometry(menu,name);
    if (closeBounds) assert.deepEqual(await close.boundingBox(),closeBounds,`${name} keeps X in place`);
    if (await forward.isVisible()) {
      const position = await forward.boundingBox();
      if (pagerBounds) assert.deepEqual(position,pagerBounds,`${name} keeps paging controls in place`);
      pagerBounds = position;
    }
    const destinations = await labels(menu.locator(`${selector}:visible`));
    assert(destinations.length > 0,`${name} page ${pages+1} must have a destination`);
    observed.push(...destinations);
    pages++;
    if (shot && shots && pages === 1) await page.waitForTimeout(300);
    if (shot && shots) await page.screenshot({path:path.join(shots,`${name}-${pages}.png`)});
    if (pages === 1 && expectPaging) { await swipe(page,menu); await geometry(menu,name); }
    if (!await forward.isVisible() || (await forward.getAttribute('aria-disabled'))==='true') break;
    assert(pages<all.length,name);
    await forward.focus(); await forward.press('Enter');
    assert(await menu.evaluate((el,sel)=>el.contains(document.activeElement)&&document.activeElement.matches(sel),selector),`${name} hands focus to the new page`);
  }
  assert.deepEqual(observed,all,`${name} preserves each destination and order`);
  if (pages > 1) {
    await back.focus(); await back.press('Enter'); await geometry(menu,name);
    assert.equal(await menu.getByRole('status').textContent(),`${pages-1} of ${pages}`);
    for (let remaining=pages-2;remaining>0;remaining--) await back.press('Enter');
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
          await inspect(p,menu,'nav a',`${role}-menu-${tag}`,role==='Finance'&&[320,932].includes(w)&&scale===200,[320,932].includes(w)&&scale===200&&theme==='dark'&&['Finance','Guide'].includes(role));
          await p.keyboard.press('Escape'); await menu.waitFor({state:'hidden'});
          await p.waitForFunction(el=>document.activeElement===el,await toggle.elementHandle());
          if (role==='Guide') continue;
          await p.locator('.hd-avatar').tap();
          const account = p.locator('.hd-menu[role="menu"]');
          await inspect(p,account,'.hd-item',`${role}-account-${tag}`);
          await account.getByRole('menuitem',{name:'Switch view',exact:true}).tap();
          if (h===235) assert.equal(await account.locator('[data-menu-heading-folded]').count(),1,'fold the redundant heading when it cannot fit with its first destination');
          await inspect(p,account,'.hd-item:not(.hd-back)',`${role}-switch-${tag}`,['Teacher','Office'].includes(role),role==='Teacher'&&[320,568].includes(w)&&scale===200&&theme==='dark');
          await account.getByRole('menuitem',{name:'Back',exact:true}).tap();
          const switchView = account.getByRole('menuitem',{name:'Switch view',exact:true});
          await switchView.waitFor();
          assert(await switchView.evaluate(el => document.activeElement===el),'Back steps up to the open account menu');
          await switchView.tap();
          const forward = account.getByRole('button',{name:next});
          if (await forward.isVisible()) await forward.tap();
          await account.getByRole('menuitem',{name:'Close account switcher'}).tap();
          await account.waitFor({state:'hidden'});
          const avatar = p.locator('.hd-avatar');
          await p.waitForFunction(el => document.activeElement===el,await avatar.elementHandle());
          await avatar.tap(); await switchView.tap();
          if (await forward.isVisible()) await forward.tap();
          await p.keyboard.press('Escape'); await account.waitFor({state:'hidden'});
          await p.waitForFunction(el => document.activeElement===el,await avatar.elementHandle());
        }
        console.log(`PASS ${w}×${h}/${scale}%/${theme}: Portal role navigation, Guide, account menus and all switcher items`);
      } finally { await ctx.close(); }
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
