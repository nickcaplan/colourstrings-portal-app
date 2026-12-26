const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(process.env.PORTAL_CANDIDATE || 'deploy');
const origin = 'https://colourstrings-portal-staging.pages.dev';
const output = process.env.SHARED_NAV_SHOTS;
const mime = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.jpg':'image/jpeg','.webp':'image/webp','.png':'image/png','.ico':'image/x-icon'};
const csp = fs.readFileSync(path.join(root,'_headers'),'utf8').split('/guide/*\n')[1]?.match(/Content-Security-Policy: (.+)/)?.[1];
async function attachLocal(context) {
  const blocked = [];
  await context.route('**/*',route => {
    const req = route.request(), uri = new URL(req.url());
    if (uri.origin !== origin || req.method() !== 'GET') { blocked.push(`${req.method()} ${uri.origin}`); return route.abort(); }
    let name = uri.pathname;
    if (/^\/guide\/[a-z0-9-]+$/.test(name)) name += '.html';
    if (/^\/explore\/finance\/(?:balances|exceptions|reminders|deposits|extras|staff|bursary)\/?$/.test(name)) name = '/explore/finance/';
    if (name.endsWith('/')) name += 'index.html';
    let file = path.resolve(root,`.${name}`);
    const routeMatch = uri.pathname.match(/^\/(explore\/staff|explore\/parents|staff|parents)\/.+/);
    if (routeMatch && !path.extname(uri.pathname) && (!fs.existsSync(file) || !fs.statSync(file).isFile())) file = path.join(root,routeMatch[1],'index.html');
    if (!file.startsWith(root+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({status:404});
    return route.fulfill({path:file,contentType:mime[path.extname(file)] ?? 'application/octet-stream', headers:csp && uri.pathname.startsWith('/guide/') ? {'content-security-policy':csp} : {}});
  });
  return blocked;
}
const focusIs = locator => locator.evaluate(node => node === document.activeElement);
const rects = selectors => selectors.map(sel => document.querySelector(sel).getBoundingClientRect().toJSON());
const shot = async (page, name) => { if (output) { fs.mkdirSync(output,{recursive:true}); await page.screenshot({path:path.join(output,`${name}.png`)}); } };
const notOpen = panel => panel.waitFor({state:'hidden'});
const activate = async (page, button) => {
  await button.evaluate(el => el.focus({preventScroll:true}));
  await page.keyboard.press('Enter');
};
async function menuControls(menu, theme) {
  const close = menu.getByRole('button',{name:'Close',exact:true});
  const other = theme==='dark' ? 'light' : 'dark';
  const toggle = menu.getByRole('button',{name:`Switch to ${other} mode`,exact:true});
  const bounds = await Promise.all([toggle.boundingBox(),close.boundingBox()]);
  assert(bounds.every(b=>b.width>=44&&b.height>=44));
  assert(bounds[0].x+bounds[0].width<=bounds[1].x);
  for (const control of [toggle,close]) {
    const offset = await control.evaluate(button=>{
      const b=button.getBoundingClientRect(),g=[...button.querySelectorAll('svg')].find(icon=>icon.checkVisibility()).getBoundingClientRect();
      return [Math.abs(b.x+b.width/2-g.x-g.width/2),Math.abs(b.y+b.height/2-g.y-g.height/2)];
    });
    assert(offset.every(delta=>delta<=0.5),`Menu glyph centre is off by ${offset.join(', ')}px`);
  }
  assert(await focusIs(close));
  assert.equal(await close.locator('svg').count(),1);
  assert.equal(await close.textContent(),'');
  assert.deepEqual(await menu.locator('nav a:visible').evaluateAll(rows => rows.map(row=>{
    const r=row.getBoundingClientRect();
    if (row.closest('.guide-menu-chapters')) {
      const text=row.firstElementChild, icon=row.lastElementChild;
      return r.height>=44 && text.scrollWidth<=text.clientWidth+1 && icon.matches('svg[aria-hidden=true]') ? null : row.textContent;
    }
    const text=row.children[1];
    const glyphs = [row.children[0],row.children[2]].filter(holder=>holder.checkVisibility());
    const centered = glyphs.every(holder=>{
      const b=holder.getBoundingClientRect(),g=holder.querySelector('svg[aria-hidden="true"]').getBoundingClientRect();
      return Math.abs(b.x+b.width/2-g.x-g.width/2)<=0.5 && Math.abs(b.y+b.height/2-g.y-g.height/2)<=0.5;
    });
    return centered && r.height>=44 && text.scrollWidth<=text.clientWidth+1 ? null : {label:row.textContent,centered,height:r.height,text:[text.scrollWidth,text.clientWidth]};
  }).filter(Boolean)),[]);
  assert(await menu.evaluate(el=>el.scrollWidth<=el.clientWidth));
  await toggle.focus(); await toggle.press('Enter');
  const back = menu.getByRole('button',{name:`Switch to ${theme} mode`,exact:true});
  assert(await focusIs(back));
  assert(await menu.evaluate(el=>el.open));
  assert.equal(await menu.evaluate(el=>el.ownerDocument.documentElement.dataset.theme),other);
  await back.press('Enter');
  assert.equal(await menu.evaluate(el=>el.ownerDocument.documentElement.dataset.theme),theme);
}
async function dismissCases(page,{menu,menuButton,search,searchButton,input,phone}) {
  const address = page.url();
  const scrolled = await page.evaluate(() => { window.scrollTo({top:440,behavior:'instant'}); return scrollY; });
  await activate(page,menuButton);
  const documentMode = await menu.evaluate(node => node.classList.contains('menu-document'));
  assert.equal(await menu.evaluate(node => node.matches(':modal')),!documentMode);
  if (documentMode) {
    const last = menu.locator('nav a').last();
    await last.scrollIntoViewIfNeeded();
    const pageScroll = await page.evaluate(()=>({y:scrollY,canScroll:document.documentElement.scrollHeight>innerHeight}));
    if (pageScroll.canScroll) assert(pageScroll.y>0);
    assert.equal(await menu.evaluate(node=>node.scrollTop),0);
  }
  const geometry = await menu.boundingBox();
  if (phone && !documentMode) assert.equal(Math.round(geometry.width),page.viewportSize().width);
  else assert.ok(Math.abs(2*geometry.x + geometry.width - page.viewportSize().width) <= 2);
  await page.keyboard.press('Escape');
  await notOpen(menu);
  await page.waitForFunction(el => document.activeElement === el,await menuButton.elementHandle());
  assert.equal(page.url(),address); await page.waitForFunction(y => window.scrollY === y,scrolled);
  await activate(page,menuButton);
  await menu.waitFor({state:'visible'});
  assert.equal(await page.evaluate(() => Number.isInteger(history.state?.__colourstringsNavigationPanel)),true);
  await page.goBack(); await notOpen(menu);
  assert.equal(page.url(),address); assert(await focusIs(menuButton));
  if (!phone && !documentMode) {
    await activate(page,menuButton); await page.mouse.click(2,2); await notOpen(menu);
    await page.waitForFunction(el => document.activeElement === el,await menuButton.elementHandle());
  }
  await activate(page,searchButton);
  assert(await focusIs(input));
  assert(await search.getByRole('listbox').isVisible());
  await input.fill('zzq-no-match');
  assert.match(await search.getByRole('status').textContent(),/no (matching|results)/i);
  const close = search.getByRole('button',{name:'Close',exact:true});
  assert(await close.evaluate(button => {
    const svg = button.querySelector('svg[aria-hidden="true"]');
    if (!svg || button.textContent.trim()) return false;
    const b = button.getBoundingClientRect(), g = svg.getBoundingClientRect();
    return b.width >= 44 && b.height >= 44 &&
      Math.abs(b.x+b.width/2-g.x-g.width/2) <= .5 && Math.abs(b.y+b.height/2-g.y-g.height/2) <= .5;
  }), 'Search dismisses with a centred, named X and a 44px touch target');
  await close.click();
  await notOpen(search);
  await page.waitForFunction(el => document.activeElement === el,await searchButton.elementHandle());
  assert.equal(page.url(),address); await page.waitForFunction(y => window.scrollY === y,scrolled);
  await activate(page,searchButton);
  await search.waitFor({state:'visible'});
  assert.equal(await page.evaluate(() => Number.isInteger(history.state?.__colourstringsNavigationPanel)),true);
  await page.goBack(); await notOpen(search);
  assert.equal(page.url(),address); assert(await focusIs(searchButton));
}

(async () => {
  const browser = await chromium.launch();
  try {
    const scenario = process.env.SHARED_NAV_ONE ? [[390,744,'dark',100]] : [
      [320,568,'light',100],[390,744,'dark',100],[1280,800,'light',100],[1440,900,'dark',100],
      [320,568,'dark',200],[390,744,'light',200],[1280,800,'dark',200],[1440,900,'light',200],[667,260,'dark',200],
    ];
    for (const [width,height,theme,scale] of scenario) {
      const phone = width < 700;
      const context = await browser.newContext({viewport:{width,height},colorScheme:theme,hasTouch:phone,serviceWorkers:'block'});
      const blocked = await attachLocal(context);
      if (scale === 200) await context.addInitScript(() => {
        const apply = () => { if (!document.documentElement) return false; document.documentElement.style.fontSize = '200%'; return true; };
        if (!apply()) { const wait = new MutationObserver(() => { if (apply()) wait.disconnect(); }); wait.observe(document,{childList:true}); }
      });
      const page = await context.newPage(); page.setDefaultTimeout(5000);
      const errors = []; page.on('pageerror',e => errors.push(e.message));
      try {
        const tag = `${width}-${height}-${theme}-${scale}`;
        const g = {menu:page.locator('#guide-menu'),menuButton:page.locator('#nav-toggle'),search:page.locator('#guide-search'),searchButton:page.locator('#search-toggle'),input:page.locator('#nav-search'),phone};
        await page.goto(`${origin}/guide/teacher-register`);
        const guideControls = ['#nav-toggle','.topbar .brand','#search-toggle'];
        const gb = await page.evaluate(rects,guideControls);
        assert(gb.every(r => r.width >= 44 && r.height >= 44));
        assert(gb[0].right <= gb[1].left && gb[1].right <= gb[2].left && gb[2].right <= width);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width);
        await shot(page,`guide-view-${tag}`);
        await g.menuButton.click();
        assert.deepEqual(await g.menu.getByRole('heading',{level:3}).allTextContents(),['Start here','For teachers','For the office','For parents']);
        assert.equal(await g.menu.locator('nav a[aria-current=page]').textContent(),'Take a register');
        assert.deepEqual(await g.menu.locator('nav section a').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),await page.evaluate(()=>window.GUIDE_INDEX.map(row=>row.url)));
        assert.equal(await g.menu.locator('a[href*="dashboard"]').count(),1);
        if (phone) {
          assert.ok(await g.menu.evaluate(el=>el.classList.contains('menu-document')&&!el.matches(':modal')),'compact Guide uses a continuous document');
          const last = g.menu.getByRole('link',{name:'Explore the Portal',exact:true});
          await last.scrollIntoViewIfNeeded();
          assert.ok(await page.evaluate(()=>scrollY)>0,'chapter access scrolls the page');
          assert.equal(await g.menu.evaluate(el=>el.scrollTop),0,'chapter index does not scroll internally');
          await shot(page,`guide-menu-end-${tag}`);
          await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
        }
        await shot(page,`guide-menu-${tag}`);
        await menuControls(g.menu,theme);
        await g.menu.getByRole('button',{name:'Close'}).click(); await notOpen(g.menu);
        await page.waitForFunction(() => document.activeElement.id === 'nav-toggle');
        await g.searchButton.click(); await g.search.getByRole('listbox').waitFor();
        await shot(page,`guide-search-${tag}`); await page.keyboard.press('Escape'); await notOpen(g.search);
        await page.waitForFunction(() => document.activeElement.id === 'search-toggle');
        await dismissCases(page,g);
        await g.menuButton.click(); await g.menu.getByRole('link',{name:'View invoices',exact:true}).click();
        await page.waitForURL(/\/guide\/parent-invoices(?:\.html)?$/);
        await page.waitForFunction(() => document.querySelector('main h1') === document.activeElement);
        await page.goBack(); await page.waitForURL(/teacher-register/); await notOpen(g.menu);
        await page.goForward(); await page.waitForURL(/parent-invoices/); await notOpen(g.menu);
        await page.reload(); await page.getByRole('heading',{level:1}).waitFor();
        await page.goto(`${origin}/guide/office-finance#family-balances`);
        await page.waitForFunction(() => {
          const delta = document.querySelector('#family-balances').getBoundingClientRect().top-document.querySelector('.topbar').getBoundingClientRect().bottom;
          return delta >= 10 && delta <= 27;
        });
        const p = {menu:page.locator('#portal-menu'),menuButton:page.locator('[data-shared-menu]'),search:page.locator('#portal-search'),searchButton:page.locator('.hd-right [data-act="search"]'),input:page.locator('#portal-query'),phone};
        await page.goto(`${origin}/explore/finance/`);
        const switchView = page.getByRole('button',{name:'Switch view',exact:true}); await switchView.waitFor();
        const portalControls = ['[data-shared-menu]','.cms-head .hd-logo','.hd-right [data-act="search"]','.hd-avatar'];
        const pb = await page.evaluate(rects,portalControls);
        assert(pb.every(r => r.width >= 44 && r.height >= 44));
        assert(pb[0].right <= pb[1].left && pb[1].right <= pb[2].left && pb[2].right <= pb[3].left && pb[3].right <= width);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width);
        assert.equal(await page.getByRole('button',{name:/Account menu/}).count(),0);
        await shot(page,`portal-finance-view-${tag}`);
        await p.menuButton.click();
        const labels = await p.menu.locator('nav a').allTextContents();
        assert.deepEqual(labels.slice(0,4),['Finance','Extras invoices','Staff invoices','Bursary report']);
        assert(!labels.some(label => /dashboard|sign out|profile/i.test(label)));
        await shot(page,`portal-finance-menu-${tag}`);
        await menuControls(p.menu,theme);
        await p.menu.getByRole('button',{name:'Close'}).click(); await notOpen(p.menu);
        await page.waitForFunction(() => document.activeElement.matches('[data-shared-menu]'));
        await p.searchButton.click(); await p.search.getByRole('listbox').waitFor();
        await shot(page,`portal-finance-search-${tag}`); await page.keyboard.press('Escape'); await notOpen(p.search);
        await page.waitForFunction(() => document.activeElement.matches('[data-act="search"]'));
        await dismissCases(page,p);
        await p.menuButton.click();
        const reminders = p.menu.getByRole('link',{name:'Payment reminders'});
        await reminders.click();
        await page.waitForURL(/\/explore\/finance\/reminders\/$/); await page.locator('#pr-reminder').waitFor();
        await page.waitForFunction(() => document.querySelector('.pr-head h1') === document.activeElement);
        assert.equal(await page.locator('.pr-head h1').evaluate(el=>getComputedStyle(el).outlineStyle),'none','Finance pointer navigation retains a quiet destination heading');
        await page.keyboard.press('Tab');
        assert.ok(await page.evaluate(()=>{const el=document.activeElement;return el.matches(':focus-visible')&&getComputedStyle(el).outlineStyle!=='none';}),'Tab still shows where focus moved');
        await page.goBack(); await page.waitForURL(`${origin}/explore/finance/`); await notOpen(p.menu);
        await page.goForward(); await page.waitForURL(/reminders/); await notOpen(p.menu);
        await page.reload(); await page.locator('#pr-reminder').waitFor();
        await page.goto(`${origin}/explore/`);
        assert.equal(await page.getByRole('button',{name:/Account menu|Switch view/}).count(),0);
        await page.getByRole('link',{name:'Teacher',exact:true}).click(); await page.locator('.hd-avatar').waitFor();
        await p.menuButton.click();
        assert.equal(await p.menu.getByRole('link',{name:'Finance',exact:true}).count(),0);
        assert.equal(await p.menu.getByRole('link',{name:'Register',exact:true}).count(),1);
        await shot(page,`portal-teacher-menu-${tag}`);
        await menuControls(p.menu,theme);
        assert.deepEqual(blocked,[]); assert.deepEqual(errors,[]);
        console.log(`PASS ${tag}: Portal Guide and Portal layout, native history, search, focus, and role gating`);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
