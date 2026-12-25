const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dir = path.resolve(process.argv[2] || 'deploy');
const origin = 'https://colourstrings-portal.pages.dev';
const types = {html:'text/html', js:'application/javascript', css:'text/css', json:'application/json', svg:'image/svg+xml', jpg:'image/jpeg'};
(async()=>{
  const browser=await chromium.launch();
  try {
    for (const [width,height,zoom,theme] of [[320,420,200,'dark'],[390,740,100,'light'],[1440,900,100,'light']]) {
      const c=await browser.newContext({viewport:{width,height},hasTouch:width<500,colorScheme:theme});
      const p=await c.newPage(), errors=[], blocked=[]; p.on('pageerror', e=>errors.push(e.message)); p.setDefaultTimeout(4500);
      await c.route('**/*',r=>{ const u=new URL(r.request().url()); if(u.origin!==origin||r.request().method()!=='GET'){blocked.push(u.origin);return r.abort();}const f=path.join(dir,u.pathname,u.pathname.endsWith('/')?'index.html':'');return fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({body:fs.readFileSync(f),contentType:types[f.split('.').pop()]||'application/octet-stream'}):r.fulfill({status:404}); });
      await p.goto(origin+'/explore/'); await p.getByRole('link',{name:'Finance',exact:true}).click();
      if(zoom===200) await p.addStyleTag({content:'html{font-size:200%}'});
      const filter=p.locator('#pr-ar-filter-trigger');
      if(width===320) await filter.tap(); else{await filter.focus();await p.keyboard.press('Enter');}
      const dialog=p.getByRole('dialog',{name:'Show',exact:true}), opts=dialog.getByRole('option');
      await dialog.waitFor(); assert.deepEqual((await opts.allTextContents()).map(s=>s.replace('✓','')), ['All families','Outstanding','Due now','Paid','Credit balance']);
      await p.waitForFunction(()=>document.documentElement.classList.contains('cms-lock'));
      assert.equal(await dialog.getByRole('option',{selected:true}).textContent(),'All families✓');
      assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('role')),'option');
      assert.equal(await opts.first().evaluate(el=>getComputedStyle(el).fontSize),zoom===200?'32px':'16px');
      assert.ok(await dialog.evaluate(e=>{const r=e.getBoundingClientRect();return r.top>=0 && r.bottom<=innerHeight&&r.right<=innerWidth;}));
      assert.ok(await dialog.getByRole('button',{name:'Close'}).evaluate(e=>e.offsetWidth>=44&&e.offsetHeight>=44));
      if(process.env.SHOTS){fs.mkdirSync(process.env.SHOTS,{recursive:true});await p.screenshot({path:path.join(process.env.SHOTS,`open-filter-${width}.png`)});}
      await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'Close');
      await p.keyboard.press('Shift+Tab');await p.keyboard.press('ArrowDown');await p.keyboard.press('ArrowDown');await p.keyboard.press('Enter');
      assert.equal(await p.locator('#pr-ar-filter').inputValue(),'due'); await p.locator('#pr-ar-results li').first().waitFor(); assert.ok(await p.locator('#pr-ar-results button[data-ar-open]').count()>0);
      assert.equal(await p.evaluate(()=>document.activeElement?.id),'pr-ar-filter-trigger');
      await p.keyboard.press(' ');await dialog.waitFor();await p.keyboard.press('End');assert.equal(await p.evaluate(()=>document.activeElement?.textContent),'Credit balance');
      await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});assert.equal(await p.locator('#pr-ar-filter').inputValue(),'due');assert.equal(await p.evaluate(()=>document.activeElement?.id),'pr-ar-filter-trigger');
      if(width<=680){
        const section=p.locator('#pr-section-trigger'), pick=p.locator('.dd-panel[data-finance-section-picker]');
        const assertInline = async () => {
          await section.waitFor();
          assert.equal(await section.count(), 1);
          assert.ok(await section.evaluate(el => {
            const head = el.closest('.cms-head');
            const theme = head?.querySelector('[data-act="theme"]');
            const logo = [...(head?.querySelectorAll('img.logo') ?? [])].find(img => img.getClientRects().length);
            if (!theme || !logo || head.firstElementChild !== el) return false;
            return el.getBoundingClientRect().right <= logo.getBoundingClientRect().left && Math.abs(el.getBoundingClientRect().top - theme.getBoundingClientRect().top) < 3;
          }), 'Finance Menu must be in the same header row as theme');
          assert.equal(await p.locator('.pr-section-picker').isVisible(), false, 'Finance picker must not take a content row');
        };
        await assertInline();
        await p.locator('.hd-right [data-act="theme"]').click();
        await assertInline();
        assert.equal(await section.locator('svg[aria-hidden="true"]').count(),1);
        assert.equal((await section.innerText()).trim(), "");
        assert.match(await section.getAttribute('aria-label'),/^Menu: Finance navigation, /);
        assert.ok(await section.evaluate(e=>e.offsetWidth>=44&&e.offsetHeight>=44));
        const active=p.locator('.pr-finance-tabs [aria-pressed="true"]');
        for(const toWide of [681,900]){
          await section.press('Enter');await pick.waitFor();
          assert.ok(await p.getByRole('dialog',{name:'Family balances',exact:true}).getByRole('heading',{name:'Family balances',exact:true}).isVisible());
          assert.ok(await pick.locator('.dd-brand img').isVisible());
          assert.equal(await pick.locator('.dd-check').count(),0);
          assert.ok(await pick.locator('.dd-list').evaluate(el=>el.scrollHeight<=el.clientHeight+1&&el.scrollTop===0),'section menu has no internal scroll');
          await pick.getByRole('option').last().scrollIntoViewIfNeeded();
          assert.equal(await pick.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(20, 40, 73)');
          await p.setViewportSize({width:toWide,height});
          await pick.waitFor({state:'hidden'});
          assert.ok(await active.evaluate(e=>e===document.activeElement));
          await p.keyboard.press('Escape');
          assert.ok(await active.evaluate(e=>e===document.activeElement));
          await p.setViewportSize({width,height});
        }
        await section.press('ArrowDown');await pick.getByRole('button',{name:'Close',exact:true}).click();
        assert.ok(await section.evaluate(e=>e===document.activeElement));
        await section.press('Enter');await p.keyboard.press('Escape');
        assert.ok(await section.evaluate(e=>e===document.activeElement));
        await section.press('Enter');await pick.getByRole('option',{name:'Staff invoices',exact:true}).click();
        assert.ok(await section.evaluate(e=>e===document.activeElement));
        await assertInline();
        await section.press('Enter');
        const reopened=p.getByRole('dialog',{name:'Staff invoices',exact:true});
        await reopened.getByRole('heading',{name:'Staff invoices',exact:true}).waitFor();
        assert.equal(await reopened.getByRole('option',{selected:true}).textContent(),'Staff invoices');
        await p.keyboard.press('Escape');
      }
      else {
        assert.equal(await p.locator('#pr-section-trigger').isVisible(), false);
        await p.getByRole('button',{name:'Staff invoices',exact:true}).click();
      }
      await p.getByRole('heading',{name:'Staff invoices',exact:true}).waitFor();
      for(const [id,label] of [['pr-si-staff','Teacher'],['pr-si-period','Pay period'],['pr-si-filter','Show pay period']]){
        await p.locator('#'+id+'-trigger').focus(); await p.keyboard.press('Enter'); const panel=p.getByRole('dialog',{name:label,exact:true});await panel.getByRole('listbox').waitFor();await panel.getByRole('button',{name:'Close',exact:true}).click(); assert.equal(await p.evaluate(()=>document.activeElement?.id),id+'-trigger');
      }
      assert.deepEqual(errors,[]); assert.deepEqual(blocked,[]); await c.close(); console.log(`PASS styled Finance options, keyboard, touch, focus, scroll lock and filter ${width}px/${zoom}%`);
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
