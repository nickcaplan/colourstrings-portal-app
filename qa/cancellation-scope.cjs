const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const origin = 'https://colourstrings-portal-staging.pages.dev';
const candidate = path.resolve(process.argv[2] || 'deploy');
const shots = process.env.CSP_CANCEL_SHOTS;
const date = '2026-12-12';
const key = 'cms-portal-guest-v1';
const mime = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.json':'application/json'};
const state = page => page.evaluate(key => JSON.parse(localStorage.getItem(key) || '{}'), key);
const snapshot = value => ({cancelled:value.cancelled || {}, audit:value.audit || [], emails:value.emails?.length || 0});
const exact = (node, name) => node.getByRole('button',{name,exact:true});
const box = async locator => { const b = await locator.boundingBox(); assert.ok(b && b.width >= 44 && b.height >= 44, `${JSON.stringify(b)}: minimum target 44×44`); };
(async () => {
  const browser = await chromium.launch();
  const rows = [];
  try {
    for (const [width,height,scale] of [[320,568,2],[390,844,1],[768,900,2],[1280,900,1],[1440,900,1],[1440,900,2]]) for (const theme of ['light','dark']) {
      for (const scope of ['lesson','class','day','office']) {
        const context = await browser.newContext({viewport:{width,height}, colorScheme:theme, serviceWorkers:'block'});
        try {
          const forbidden=[];
          await context.route('**/*', route => {
            const req=route.request(), url=new URL(req.url());
            if (url.origin!==origin || req.method()!=='GET') { forbidden.push([req.method(),url.origin]); return route.abort(); }
            const pathname=url.pathname;
            let file=path.resolve(candidate, `.${pathname}${pathname.endsWith('/')?'index.html':''}`);
            if (!file.startsWith(candidate+path.sep)) return route.abort();
            if ((!fs.existsSync(file)||!fs.statSync(file).isFile()) && /^\/explore\/staff\/[a-z0-9/-]+$/.test(pathname)) file=path.join(candidate,'explore/staff/index.html');
            if (!fs.existsSync(file)||!fs.statSync(file).isFile()) return route.fulfill({status:404});
            return route.fulfill({path:file,contentType:mime[path.extname(file)]||'application/octet-stream'});
          });
          const page=await context.newPage(); page.setDefaultTimeout(4800);
          await page.clock.setFixedTime(new Date(`${date}T12:00:00Z`));
          const go=async (route) => {assert.equal((await page.goto(origin+route)).status(),200); await page.locator('.hd-avatar').waitFor();};
          if (scope==='office') {
            await go('/explore/staff/?role=teacher');
            await go(`/explore/staff/register/${date}`);
            await exact(page,'All present for the day').click();
            await page.locator('.reglist .chip.Present').first().waitFor();
            await page.evaluate(({key,date})=>{
              const fixture=JSON.parse(localStorage.getItem(key));
              for (const row of fixture.slots) if (row.teacherId==='t-maple' && [date,'2026-12-05'].includes(row.date)) delete fixture.marks[row.id];
              localStorage.setItem(key,JSON.stringify(fixture));
            },{key,date});
            await go('/explore/staff/?role=office');
            await go('/explore/staff/registers');
            await page.locator('#eTeacher').selectOption('t-maple');
            await page.locator('#eDate').selectOption('2026-12-05');
            if (scale===2) await page.addStyleTag({content:'html{font-size:200% !important}'});
            await exact(page,'Open register to edit').press('Enter');
            await page.locator('.officemode .banner.pastb').waitFor();
            assert.equal(await page.locator('.officemode .banner.pending,.officemode .banner.cx').count(),0);
            const earlier=snapshot(await state(page));
            await exact(page,'Cancel a lesson').press('Enter');
            const dialog=page.getByRole('dialog');
            const lesson=dialog.getByRole('combobox',{name:'Lesson',exact:true});
            const selected=await lesson.locator('option').nth(1).getAttribute('value');
            await lesson.selectOption(selected);
            await exact(dialog,'Review cancellation').press('Enter');
            await dialog.getByRole('heading',{name:'Confirm cancellation',exact:true}).waitFor();
            await page.keyboard.press('Tab');
            assert.ok(await exact(dialog,'Back to edit').evaluate(e=>e===document.activeElement));
            await page.keyboard.press('Tab');
            assert.ok(await exact(dialog,'Cancel lesson').evaluate(e=>e===document.activeElement));
            await page.keyboard.press('Enter');
            await dialog.waitFor({state:'detached'});
            const receipt=page.locator('.officemode [data-cx-result][role=status]');
            await receipt.waitFor();
            await page.waitForFunction(()=>document.activeElement?.matches('[data-cx-result][role=status]'));
            assert.equal(await receipt.innerText(),'Lesson cancelled');
            const saved=snapshot(await state(page));
            const savedKey=`t-maple@2026-12-05|L|${selected.split('@')[0]}`;
            assert.deepEqual(Object.keys(saved.cancelled).filter(k=>!(k in earlier.cancelled)),[savedKey]);
            if (shots) { fs.mkdirSync(shots,{recursive:true}); await page.screenshot({path:path.join(shots,`cancel-office-receipt-${width}-${scale}-${theme}.png`)}); }
            await page.keyboard.press('Enter');
            assert.deepEqual(snapshot(await state(page)),saved,'Enter on the Office receipt cannot Undo');
            const undo=page.locator(`[data-act=uncx][data-k=${JSON.stringify(savedKey)}]`);
            await undo.press('Enter');
            await undo.waitFor({state:'detached'});
            await page.waitForFunction(()=>document.activeElement?.matches('[data-cx-result][role=status]'));
            assert.equal(await receipt.innerText(),'Cancellation undone');
            assert.deepEqual(snapshot(await state(page)).cancelled,earlier.cancelled);
            assert.equal(snapshot(await state(page)).emails,earlier.emails);
            // Ordinary Teacher-only attendance feedback must stay hidden in Office.
            await exact(page,'All present for the day').press('Enter');
            await exact(page,'All present for the day').waitFor({state:'detached'});
            assert.equal(await page.locator('.officemode .banner.pending,.officemode .banner.cx').count(),0);
            assert.deepEqual(forbidden,[], 'Office requests stayed local and read-only');
            rows.push([width,scale,theme,scope]);
            continue;
          }
          await go('/explore/staff/?role=teacher');
          const url=`/explore/staff/register/${date}`;
          await go(url);
          await exact(page,'All present for the day').click();
          await page.locator('.reglist .chip.Present').first().waitFor();
          // Capture a persisted guest fixture, then reset any attendance changed while seeding it.
          // Shipped fictional data has no class: add one only to the disposable browser for that case.
          await page.evaluate(({key,date,scope}) => {
            const value=JSON.parse(localStorage.getItem(key));
            const lessons=value.slots.filter(row=>row.teacherId==='t-maple'&&row.date===date);
            for (const [i,row] of lessons.entries()) {
              delete value.marks[row.id];
              if (scope==='class') {
                for (const [part,time] of [['Morning','09:00 - 09:30'],['Afternoon','13:00 - 13:30']]) {
                  const group=`Fictional ensemble (${part})`;
                  value.slots.push({...row,id:`scope-test-group-${part}-${i}`,kind:'group',time,title:group,group});
                }
              }
              if (scope==='lesson' && i===1) value.cancelled[`t-maple@${date}|L|${row.id.split('@')[0]}`]={reason:'Older fictional cancellation',at:'09:00',email:false,label:'Earlier lesson'};
            }
            localStorage.setItem(key,JSON.stringify(value));
          },{key,date,scope});
          await go(url);
          if (scale===2) await page.addStyleTag({content:'html{font-size:200% !important}'});
          const previous=snapshot(await state(page));
          const outer=exact(page,'Cancel a lesson');
          const d=page.getByRole('dialog');
          await outer.click();
          const kind=d.getByLabel('What to cancel');
          assert.equal(await kind.inputValue(),'lesson');
          assert.equal(await d.getByRole('combobox',{name:'Lesson',exact:true}).inputValue(),'');
          assert.ok(await exact(d,'Review cancellation').isDisabled());
          assert.equal(await d.getByRole('combobox',{name:'Class',exact:true}).count(),0);
          assert.equal(await page.evaluate(()=>document.activeElement?.id),'cxScope');
          if (scope==='lesson') {
            await page.keyboard.press('Escape');
            await d.waitFor({state:'detached'});
            await page.locator('.reglist [data-act=status] .chip').first().click();
            await d.getByRole('button',{name:'Cancelled…',exact:true}).click();
            assert.match(await d.getByRole('combobox',{name:'Lesson',exact:true}).inputValue(),/lesson-fixture-/);
          } else {
            await kind.selectOption(scope);
            await d.getByRole('combobox',{name:'Lesson',exact:true}).waitFor({state:'detached'});
            if (scope==='class') {
              const select=d.getByRole('combobox',{name:'Class',exact:true});
              assert.deepEqual(await select.locator('option').allTextContents(),['Choose a class','Fictional ensemble (Morning)','Fictional ensemble (Afternoon)']);
              await select.selectOption({label:'Fictional ensemble (Afternoon)'});
              assert.equal(await d.locator('#cxClassName').innerText(),'Fictional ensemble (Afternoon)');
            } else {
              assert.equal(await d.getByRole('combobox',{name:'Class',exact:true}).count(),0);
            }
          }
          await d.getByLabel('Reason (optional)').fill('Fictional test reason');
          if (scope==='class') await d.getByLabel('Email the parents').check();
          const review=exact(d,'Review cancellation'); await box(review); await review.click();
          await d.getByRole('heading',{name:'Confirm cancellation'}).waitFor();
          assert.deepEqual(snapshot(await state(page)),previous,'Review cannot write');
          assert.match(await d.locator('#cxSummary').innerText(),scope==='day'? /All lessons/ : scope==='class' ? /Fictional ensemble \(Afternoon\)/ : /Milo Alderby/);
          assert.match(await d.locator('#cxSummary').innerText(),/12th December/);
          await d.getByText(scope==='class' ? 'Parent email requested. No email will be sent.' : 'No email requested.', {exact:true}).waitFor();
          assert.equal(await page.evaluate(()=>document.activeElement?.textContent.trim()),'Confirm cancellation');
          await page.keyboard.press('Enter');
          assert.deepEqual(snapshot(await state(page)),previous,'Enter on the review heading cannot cancel');
          const goBack=exact(d,'Back to edit'); await box(goBack);
          await page.keyboard.press('Tab');
          assert.ok(await goBack.evaluate(e=>e===document.activeElement));
          await page.keyboard.press('Enter');
          await kind.waitFor(); assert.equal(await kind.inputValue(),scope);
          assert.equal(await d.getByLabel('Reason (optional)').inputValue(),'Fictional test reason');
          if (scope==='class') assert.ok(await d.getByLabel('Email the parents').isChecked());
          if (scope==='day') await d.getByLabel('Reason (optional)').fill('');
          await review.click(); await d.getByRole('heading',{name:'Confirm cancellation'}).waitFor();
          const submit=exact(d,scope==='day'?'Cancel all lessons':scope==='class'?'Cancel class':'Cancel lesson');
          await box(submit);
          assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
          assert.ok(await d.evaluate(e=>e.scrollWidth<=e.clientWidth));
          if (scope==='class') {
            const selectedName = await d.locator('#cxSummary strong').boundingBox();
            assert.ok(selectedName.y >= 0 && selectedName.y + selectedName.height <= height, 'The selected full class name is visible on entry to review');
          }
          if (shots && scope!=='lesson') { fs.mkdirSync(shots,{recursive:true}); await page.screenshot({path:path.join(shots,`cancel-${scope==='class'?'class-':''}review-${width}-${scale}-${theme}.png`)}); }
          await submit.scrollIntoViewIfNeeded();
          const submitRect = await submit.boundingBox();
          assert.ok(submitRect.y >= 0 && submitRect.y + submitRect.height <= height + 1, 'Confirmation can be brought fully into view');
          if (scope==='day' && scale===2) {
            await page.keyboard.press('Escape'); await d.waitFor({state:'detached'});
            assert.deepEqual(snapshot(await state(page)), previous, 'Escape cannot write');
            assert.ok(await outer.evaluate(el=>el===document.activeElement));
          } else {
            await submit.click(); await d.waitFor({state:'detached'});
            const after=snapshot(await state(page));
            const added=Object.keys(after.cancelled).filter(id=>!(id in previous.cancelled));
            assert.equal(added.length,1);
            const pattern=scope==='day'? /^t-maple@2026-12-12$/ : scope==='class' ? /^t-maple@2026-12-12\|C\|Fictional ensemble \(Afternoon\)$/ : /^t-maple@2026-12-12\|L\|lesson-fixture-3-0$/;
            assert.match(added[0],pattern);
            assert.equal(after.cancelled[added[0]].reason,scope==='day'?'':'Fictional test reason');
            assert.equal(after.cancelled[added[0]].email,scope==='class');
            assert.equal(after.audit.length,previous.audit.length+1);
            assert.equal(after.emails,previous.emails,'No email or message sent');
            if (scope==='lesson') {
              assert.equal(Object.keys(previous.cancelled).length,1);
              assert.equal(await page.locator('[data-act=uncx]').count(),2);
            }
            await page.waitForFunction(()=>document.activeElement?.matches('[data-cx-result]'));
            if (shots && scope==='lesson') await page.screenshot({path:path.join(shots,`cancel-focus-${width}-${scale}-${theme}.png`)});
            await page.keyboard.press('Enter');
            assert.deepEqual(snapshot(await state(page)),after,'Enter on the result cannot undo this or any earlier cancellation');
            const undo=scope==='day'?page.locator('[data-act=restore]'):page.locator('[data-act=uncx]').filter({hasText:'Undo'}).and(page.locator(`[data-k=${JSON.stringify(added[0])}]`));
            if (scope==='class') {
              assert.equal(await undo.getAttribute('aria-label'),'Undo cancellation: class Fictional ensemble (Afternoon)');
              assert.match(after.audit.at(-1).what,/cancelled class Fictional ensemble \(Afternoon\)/);
            }
            await undo.click();
            await undo.waitFor({state:'detached'});
            await page.waitForFunction(()=>document.activeElement?.matches('[data-cx-result]'));
            assert.deepEqual(snapshot(await state(page)).cancelled,previous.cancelled,'Undo returns to exact previous fixture state');
          }
          assert.deepEqual(forbidden,[], 'All requests stayed local and read-only');
          rows.push([width,scale,theme,scope]);
        } catch (error) { throw new Error(`${width}px at ${scale*100}% ${theme}, ${scope}`, {cause:error}); }
        finally { await context.close(); }
      }
    }
  } finally { await browser.close(); }
  console.log(`Passed ${rows.length} scoped cancellation cases (fictional, isolated, no sends).`);
})().catch(error=>{console.error(error);process.exitCode=1;});
