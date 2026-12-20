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
  ['Parent', 320, 620, 'dark', 200], ['Office', 360, 680, 'light', 100],
  ['Teacher', 667, 320, 'dark', 200],
  ['Parent', 320, 235, 'dark', 200], ['Parent', 320, 235, 'light', 200],
  ['Parent', 320, 236, 'dark', 200], ['Parent', 320, 236, 'light', 200],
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
        await trigger.waitFor();
        if (wide) { await trigger.focus(); await p.keyboard.press('Enter'); } else await trigger.tap();
        const panel = p.locator('#portal-search');
        const input = p.getByRole('combobox',{name:'Search the Portal',exact:true});
        const focused = el => el.evaluate(e => e===document.activeElement);
        const title = panel.getByRole('heading',{name:'Search the Portal'});
        assert(await focused(input));
        assert.equal(await panel.evaluate(e => e.matches(':modal')),true);
        assert.equal(await trigger.getAttribute('aria-expanded'),'true');
        const shot = async name => { if(process.env.SHOTS) await p.screenshot({path:path.join(process.env.SHOTS,name+'.png')}); };
        assert.equal(await input.getAttribute('placeholder'),wide?null:'Page or name');
        const phoneFieldFits = async () => panel.evaluate(dialog => {
          const bounds = el => el.getBoundingClientRect();
          const frame = bounds(dialog), row = bounds(dialog.querySelector('.portal-search-row'));
          const field = bounds(dialog.querySelector('input')), cue = bounds(dialog.querySelector('.portal-search-cue'));
          return row.left >= frame.left && row.right <= frame.right && field.left >= row.left && field.right <= row.right
            && field.top >= frame.top && field.bottom <= frame.bottom && field.height >= 44
            && cue.left >= field.left && cue.right < field.right && cue.top >= field.top && cue.bottom <= field.bottom
            && field.right <= innerWidth && dialog.scrollWidth <= dialog.clientWidth;
        });
        const tapNativeClear = async () => {
          // The Chromium native search clear is rendered inside the right padding/decoration area.
          const field = await input.boundingBox();
          const clearX = field.x + field.width - (size === 200 ? 27 : 23);
          await p.touchscreen.tap(clearX, field.y + field.height / 2);
          assert.equal(await input.inputValue(), '', 'tap native clear inside the unclipped field');
          await panel.getByRole('listbox',{name:'Suggested pages'}).waitFor();
          assert(await phoneFieldFits(), 'empty field fits after tapping native clear');
        };
        if (!wide) {
          assert(await phoneFieldFits(), 'phone field and cue fit before typing');
          assert(await panel.locator('.portal-search-cue').isVisible());
          const panelRect = await panel.boundingBox();
          assert.equal(panelRect.width,width); assert.equal(panelRect.height,height);
          await shot(`phone-${role.toLowerCase()}-${width}-${height}-${size}-open`);
          if (height === 235 || height === 236) await shot(`phone-${theme}-${width}-${height}-${size}-empty`);
          await input.tap(); assert(await focused(input));
        }
        {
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
          await shot(`${wide?'desktop':'phone'}-${role.toLowerCase()}-${width}-${height}-${size}-suggestions`);
          await p.keyboard.press('ArrowUp');
          const active = suggestions.getByRole('option',{selected:true});
          await fits(active); await fits(close, false); await fits(input, false);
          if (width===700) await shot(`desktop-${role.toLowerCase()}-${width}-${height}-${size}-keyboard`);
          if (width===700) { await p.keyboard.press('ArrowDown'); await fits(active); await p.keyboard.press('ArrowDown'); await fits(active); }
        }
        if (!wide) {
          // Model keyboard resize on Chromium's VisualViewport while layout height stays fixed.
          const setVisualHeight = usableHeight => p.evaluate(usableHeight => {
            const vv = visualViewport;
            Object.defineProperty(vv, 'height', { configurable: true, value: usableHeight });
            Object.defineProperty(vv, 'offsetTop', { configurable: true, value: 12 });
            vv.dispatchEvent(new Event('resize'));
          }, usableHeight);
          if (width === 320 && height > 250) {
            await setVisualHeight(250);
            const fitsSuggestion = await panel.evaluate(dialog => {
              const bounds = el => el.getBoundingClientRect();
              const cue = bounds(dialog.querySelector('.portal-search-cue'));
              const field = bounds(dialog.querySelector('input'));
              const close = bounds(dialog.querySelector('button'));
              const list = bounds(dialog.querySelector('[role=listbox]'));
              const option = bounds(dialog.querySelector('[role=option]'));
              return [close,field,option].every(r => r.y >= 12 && r.bottom <= 262 && r.height >= 44)
                && cue.x >= field.x && cue.right <= field.right && cue.y >= field.y && cue.bottom <= field.bottom
                && option.y >= list.y && option.bottom <= list.bottom;
            });
            assert(fitsSuggestion, '320px at 200%: full first suggestion, field, cue and Close in 250px visible height');
            await shot('phone-parent-320-620-200-suggestions-viewport');
          }
          const usableHeight = width === 667 ? 175 : width === 320 ? 200 : 250;
          await setVisualHeight(usableHeight);
          await input.fill(first[role]);
          const result = panel.getByRole('option',{name:new RegExp('^'+first[role]+' Page$')});
          await result.waitFor();
          assert(await phoneFieldFits(), 'phone field and cue fit after typing with simulated keyboard');
          const fits = await panel.evaluate((dialog, usableHeight) => {
            const field = dialog.querySelector('input').getBoundingClientRect();
            const close = dialog.querySelector('button').getBoundingClientRect();
            const option = dialog.querySelector('[role=option]').getBoundingClientRect();
            const list = dialog.querySelector('[role=listbox]').getBoundingClientRect();
            return [field,close,option].every(r=>r.y>=12 && r.bottom<=12+usableHeight && r.height>=44) && option.bottom<=list.bottom;
          }, usableHeight);
          assert(fits, `keyboard-sized viewport: ${role} ${width} ${size}`);
          await shot(`phone-${role.toLowerCase()}-${width}-${height}-${size}-typing-viewport`);
          await tapNativeClear();
          await p.evaluate(() => { delete visualViewport.height; delete visualViewport.offsetTop; visualViewport.dispatchEvent(new Event('resize')); });
          await input.fill(''); await p.getByRole('listbox',{name:'Suggested pages'}).waitFor();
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
        if (!wide) {
          assert(await phoneFieldFits(), 'phone field fits after typing at the original layout height');
          if (height === 235 || height === 236) await shot(`phone-${theme}-${width}-${height}-${size}-clear-visible`);
          await tapNativeClear();
          await input.fill(first[role]); await result.waitFor();
        }

        if (wide) { await input.fill(''); await p.getByRole('listbox',{name:'Suggested pages'}).waitFor(); await input.fill(first[role]); await result.waitFor(); }
        if (height<=220) await shot(`desktop-${role.toLowerCase()}-${width}-${height}-${size}-result`);
        if (width===1440 || width===390 || width===320) await shot(`${wide?'desktop':'mobile'}-${role.toLowerCase()}-${width}-${size}-result`);
        await p.keyboard.press('Escape'); await panel.waitFor({state:'detached'}); assert(await focused(trigger));
        await trigger.click();
        if (wide) await p.mouse.click(5,5); else await p.keyboard.press('Escape');
        await panel.waitFor({state:'detached'}); assert.equal(await trigger.getAttribute('aria-expanded'),'false');
        if (wide) assert(await focused(trigger));
        await trigger.click(); await panel.getByRole('button',{name:'Close',exact:true}).click(); await panel.waitFor({state:'detached'}); assert(await focused(trigger));
        await trigger.click();
        if (!wide) await input.tap();
        await panel.getByRole('option',{name:new RegExp('^'+first[role]+' Page$')}).waitFor();
        if (role==='Parent') await panel.getByRole('option',{name:new RegExp('^'+first[role]+' Page$')}).click();
        else { await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); }
        await panel.waitFor({state:'detached'});
        const route = {Teacher:/\/staff\/register\//, Parent:/\/parents\/timetable$/, Office:/\/staff\/registers$/}[role];
        await p.waitForURL(route);
        await p.waitForFunction(() => document.activeElement?.matches('.pagetitle, main h1, .dash-head h2, .section-announcement'));
        assert.deepEqual(errors,[]);
        console.log('PASS',role,width,height,theme,size,wide?'desktop modal':'mobile full-screen panel');
      } finally { await cx.close(); }
    }));
  } finally { await b.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
