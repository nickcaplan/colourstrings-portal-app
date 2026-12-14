const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve('deploy'), origin = 'https://colourstrings-portal.pages.dev';
const scenarios = [
  ['Teacher', 1440, 900, 'light', 100], ['Parent', 1280, 800, 'dark', 100],
  ['Office', 1024, 520, 'light', 200], ['Teacher', 700, 320, 'dark', 200],
  ['Teacher', 700, 260, 'dark', 200], ['Parent', 700, 240, 'light', 200],
  ['Teacher', 700, 220, 'dark', 200], ['Parent', 700, 200, 'light', 200], ['Office', 700, 200, 'dark', 200],
  ['Teacher', 699, 430, 'light', 100], ['Teacher', 390, 850, 'light', 100],
  ['Parent', 320, 620, 'dark', 200],
];
const pages = {Teacher:['Register','Timetable','Notes'], Parent:['Timetable','Register','Invoices'], Office:['Registers','Activity','People','Rooms']};
const first = { Teacher:'Register', Parent:'Timetable', Office:'Registers' };
(async () => {
  const b = await chromium.launch();
  try {
    await Promise.all(scenarios.map(async ([role, width, height, theme, size]) => {
      const wide = width >= 700;
      const cx = await b.newContext({ viewport: { width, height }, colorScheme:theme, hasTouch: !wide });
      try {
        const p = await cx.newPage(), errors = [];
        p.on('pageerror', e => errors.push(e.message));
        p.setDefaultTimeout(5000);
        await p.route('**/*', r => {
          const u = new URL(r.request().url());
          if (u.origin !== origin || r.request().method() !== 'GET') { errors.push('Nonlocal or write request'); return r.abort(); }
          let f = path.join(root, u.pathname, u.pathname.endsWith('/') ? 'index.html' : '');
          if (!fs.existsSync(f) && /^\/explore\/(staff|parents)\//.test(u.pathname) && !path.extname(u.pathname)) f = path.join(root, u.pathname.split('/').slice(0,3).join('/'),'index.html');
          return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({path:f}) : r.fulfill({status:404});
        });
        await p.goto(origin+'/explore/');
        assert.equal(await p.getByRole('button',{name:'Search',exact:true}).count(),0);
        await p.getByRole('link',{name:role,exact:true}).click();
        if (size > 100) await p.addStyleTag({content:`html{font-size:${size}%}`});
        const trigger = p.getByRole('button',{name:'Search',exact:true});
        await trigger.waitFor(); await trigger.focus(); await p.keyboard.press('Enter');
        const panel = p.locator('#portal-search');
        const input = p.getByRole('combobox',{name:'Search the Portal',exact:true});
        const focused = el => el.evaluate(e => e===document.activeElement);
        assert(await focused(input));
        assert.equal(await panel.evaluate(e => e.matches(':modal')),wide);
        assert.equal(await trigger.getAttribute('aria-expanded'),'true');
        const shot = async name => { if(process.env.SHOTS) await p.screenshot({path:path.join(process.env.SHOTS,name+'.png')}); };
        if (wide) {
          await p.getByRole('dialog',{name:'Search the Portal'}).waitFor();
          const suggestions = p.getByRole('listbox',{name:'Suggested pages'});
          await suggestions.waitFor();
          const titles = await suggestions.locator('.sg-label').allTextContents();
          assert(titles.length >= Math.min(3,pages[role].length) - Number(role==='Parent'));
          assert(titles.every(t => pages[role].includes(t)), JSON.stringify({role,titles}));
          assert.equal(await trigger.evaluate(e => {e.focus(); return e===document.activeElement}),false, 'background inert while modal');
          const close = panel.getByRole('button',{name:'Close',exact:true});
          await p.keyboard.press('Tab'); assert(await focused(close));
          assert(await suggestions.isVisible());
          await p.keyboard.press('Shift+Tab'); assert(await focused(input));
          await p.keyboard.press('Enter'); assert(await panel.isVisible());
          const fits = async (locator, withinList = true) => {
            const rect = await locator.boundingBox(), dlg = await panel.boundingBox(), list = await suggestions.boundingBox();
            const clipTop = withinList ? Math.max(0, dlg.y, list.y) : Math.max(0, dlg.y);
            const clipBottom = withinList ? Math.min(height, dlg.y+dlg.height, list.y+list.height) : Math.min(height, dlg.y+dlg.height);
            assert(rect.y >= clipTop - 1 && rect.y + rect.height <= clipBottom + 1, JSON.stringify({role,width,height,rect,clipTop,clipBottom}));
          };
          await fits(suggestions.getByRole('option').first());
          await fits(close, false); await fits(input, false);
          assert((await close.boundingBox()).height >= 44);
          await shot(`desktop-${role.toLowerCase()}-${width}-${height}-${size}-suggestions`);
          await p.keyboard.press('ArrowUp');
          const active = suggestions.getByRole('option',{selected:true});
          await fits(active); await fits(close, false); await fits(input, false);
          if (width===700) await shot(`desktop-${role.toLowerCase()}-${width}-${height}-${size}-keyboard`);
          if (width===700) { await p.keyboard.press('ArrowDown'); await fits(active); await p.keyboard.press('ArrowDown'); await fits(active); }
        } else {
          assert.equal(await p.getByRole('search',{name:'Portal'}).count(),1);
          assert.equal(await panel.evaluate(e=>e.previousElementSibling.matches('.cms-head')),true);
          assert.equal(await panel.getByRole('option').count(),0);
        }
        if(role==='Office') {
          for(const term of process.env.CSP_MODE === 'staging' ? ['Finance','Onboarding'] : ['Onboarding']) {
            await input.fill(term);
            await panel.getByText('No results',{exact:true}).waitFor();
            assert.equal(await panel.getByRole('option').count(),0);
          }
        }
        await input.fill('zzzz-no-results'); await panel.getByText('No results',{exact:true}).waitFor();
        await input.fill(first[role]);
        const result = panel.getByRole('option',{name:new RegExp('^'+first[role]+' Page$')});
        await result.waitFor();
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
        if (wide) { await input.fill(''); await p.getByRole('listbox',{name:'Suggested pages'}).waitFor(); await input.fill(first[role]); await result.waitFor(); }
        if (height<=220) await shot(`desktop-${role.toLowerCase()}-${width}-${height}-${size}-result`);
        if (width===1440 || width===390 || width===320) await shot(`${wide?'desktop':'mobile'}-${role.toLowerCase()}-${width}-${size}-result`);
        await p.keyboard.press('Escape'); assert.equal(await panel.count(),0); assert(await focused(trigger));
        await trigger.click();
        if (wide) await p.mouse.click(5,5); else await trigger.click();
        assert.equal(await panel.count(),0); assert.equal(await trigger.getAttribute('aria-expanded'),'false');
        if (wide) assert(await focused(trigger));
        await trigger.click(); await panel.getByRole('button',{name:'Close',exact:true}).click(); assert(await focused(trigger));
        await trigger.click();
        if (!wide) await input.fill(first[role]);
        await panel.getByRole('option',{name:new RegExp('^'+first[role]+' Page$')}).waitFor();
        if (role==='Parent') await panel.getByRole('option',{name:new RegExp('^'+first[role]+' Page$')}).click();
        else { await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); }
        assert.equal(await panel.count(),0);
        const route = {Teacher:/\/staff\/register\//, Parent:/\/parents\/timetable$/, Office:/\/staff\/registers$/}[role];
        await p.waitForURL(route);
        await p.waitForFunction(() => document.activeElement?.matches('.pagetitle, main h1, .dash-head h2, .section-announcement'));
        assert.deepEqual(errors,[]);
        console.log('PASS',role,width,height,theme,size,wide?'desktop modal':'mobile inline');
      } finally { await cx.close(); }
    }));
  } finally { await b.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
