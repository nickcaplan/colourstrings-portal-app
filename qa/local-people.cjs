const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dir = path.resolve(process.argv[2] || 'deploy');
const rewrites = fs.readFileSync(path.join(dir,'_redirects'),'utf8').split('\n').map(l=>l.split(/\s+/));
assert.ok(rewrites.some(([from,to,status]) => from==='/explore/staff/people' && to==='/explore/staff/' && status==='200'));
const types = {'.js':'application/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const stage = 'https://staging.colourstrings-portal.pages.dev';
const prod = 'https://colourstrings-portal.pages.dev';
const shots = process.env.PEOPLE_SHOTS;
const target = process.env.PORTAL_PEOPLE_ORIGIN || stage;
assert.ok([stage,prod].includes(target));
(async () => {
  const b = await chromium.launch();
  try {
    for (const [width, scale, scheme] of [[320,200,"light"], [320,200,"dark"], [390,100,"light"], [390,100,"dark"], [1280,100,"dark"], [1440,100,"light"]]) {
      const c = await b.newContext({viewport:{width,height:950},colorScheme:scheme,hasTouch:width===320,serviceWorkers:'block'});
      const blocked = [], errors = [];
      await c.route('**/*', r => {
        const u = new URL(r.request().url());
        if (![stage,prod].includes(u.origin) || r.request().method() !== 'GET') { blocked.push(r.request().method()); return r.abort(); }
        const route = rewrites.find(([from,to,status])=>u.pathname===from && status==='200')?.[1] || u.pathname;
        let f = path.resolve(dir, '.'+(route.endsWith('/')?route+'index.html':route));
        if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f=path.join(f,'index.html');
        if (!fs.existsSync(f) && !path.extname(u.pathname) && /^\/explore\/(staff|parents)\//.test(u.pathname)) f=path.join(dir,'explore',u.pathname.split('/')[2],'index.html');
        if (!f.startsWith(dir+path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return r.fulfill({status:404});
        return r.fulfill({body:fs.readFileSync(f),contentType:types[path.extname(f)]||'application/octet-stream'});
      });
      const p = await c.newPage(); p.setDefaultTimeout(3000); p.on('pageerror', e => errors.push(e.message));
      const by = name => p.getByRole('button',{name:name==='Cancel' && termTesting ? 'Cancel recurring lesson change' : name,exact:true});
      let termTesting=false;
      const nav = async name => { if (await by(name).waitFor({timeout:800}).then(()=>true,()=>false)) await by(name).click(); else { await by('Menu').click(); await p.locator('.section-panel[open]').getByRole('button',{name,exact:true}).click(); } };
      const as = async (role, origin=target) => {await p.goto(origin+'/explore/'); await p.getByRole('link',{name:role,exact:true}).click();};
      const checkLayout = async () => {
        const trueAt = await p.locator('.local-person-form').evaluate(f=>[...f.querySelectorAll('input,select,button')].every(e=>{ const size=e.getBoundingClientRect(); if(e.tagName==='SELECT') { const s=getComputedStyle(e); if(size.height-parseFloat(s.paddingTop)-parseFloat(s.paddingBottom)-parseFloat(s.borderTopWidth)-parseFloat(s.borderBottomWidth)<parseFloat(s.fontSize)*1.2)return false; } return size.height>=44; }));
        assert.ok(trueAt); assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      };
      await as('Office'); await nav('People');
      if (scale===200) await p.addStyleTag({content:'html{font-size:200%}body,.local-person-form{font-size:1rem!important}.local-person-form button{font-size:inherit!important}'});
      const openByKeyboard = async label => {
        await by(label).focus(); await p.keyboard.press('Enter');
        await p.waitForFunction(()=>document.activeElement?.id==='localPersonName');
        assert.equal(await p.locator('#localPersonName').evaluate(el=>{const r=el.getBoundingClientRect(); return r.top>=0 && r.bottom<=innerHeight;}),true);
        if(shots) {fs.mkdirSync(shots,{recursive:true}); await p.screenshot({path:path.join(shots,`keyboard-${label.replace(' ','-')}-${width}-${scale}-${scheme}.png`)});}
      };
      if (width===320) {
        await by('Add teacher').tap(); await p.waitForFunction(()=>document.activeElement?.id==='localPersonTitle');
        await by('Cancel').tap();
      }
      for (const label of ['Add teacher','Add pupil']) {
        await openByKeyboard(label);
        await by('Cancel').focus(); await p.keyboard.press('Enter');
        await p.waitForFunction(label=>document.activeElement?.textContent?.trim()===label,label);
      }
      await openByKeyboard('Add teacher');
      await checkLayout(); await by('Save teacher').click(); await p.getByRole('alert').getByText('Enter a fictional name using letters.').waitFor();
      await p.getByLabel('Full name').fill('Selene Thornmere-Bramblewood'); await p.getByLabel('Department').selectOption('Violin/Viola'); await p.getByLabel('Usual room (optional)').fill('Juniper Room'); assert.equal(await p.locator('#localPersonError').isVisible(),false);
      if(shots) {fs.mkdirSync(shots,{recursive:true});await p.screenshot({path:path.join(shots,`teacher-${width}-${scale}-${scheme}.png`)});}
      await by('Save teacher').click(); await p.getByText('Selene Thornmere-Bramblewood added. Saved in this browser.',{exact:true}).waitFor(); await p.waitForFunction(()=>document.activeElement?.id==='localPersonSaved');
      await openByKeyboard('Add pupil'); await p.getByLabel('Full name').fill('Iona Brackenmere'); await p.getByLabel('Teacher',{exact:true}).selectOption({label:'Selene Thornmere-Bramblewood'}); await checkLayout();
      if (scale===200) {
        const select = p.locator('#localPersonTeacher');
        assert.ok(await select.evaluate(e=>parseFloat(getComputedStyle(e).paddingInlineEnd)>=40));
        await p.locator('#localPersonTeacherSelected').getByText('Selene Thornmere-Bramblewood',{exact:true}).waitFor();
        assert.ok(await p.locator('#localPersonTeacherSelected').evaluate(e=>e.scrollWidth<=e.clientWidth));
      }
      if(shots) await p.screenshot({path:path.join(shots,`pupil-${width}-${scale}-${scheme}.png`)});
      await by('Save pupil').click(); await p.getByText('Iona Brackenmere added. Saved in this browser.',{exact:true}).waitFor(); await p.waitForFunction(()=>document.activeElement?.id==='localPersonSaved');
      await by('Iona Brackenmere').click(); await p.getByRole('heading',{name:'Iona Brackenmere',exact:true}).waitFor();
      assert.equal(await by('Email parent or carer').count(),0);
      await p.goto(target+'/explore/staff/people'); await by('Iona Brackenmere').waitFor();
      await nav('Activity'); await p.getByText('added pupil Iona Brackenmere',{exact:false}).first().waitFor();
      await nav('Rooms'); assert.equal(await p.getByLabel('Selene Thornmere-Bramblewood',{exact:true}).getAttribute('placeholder'),'Juniper Room (expected)');
      await as('Teacher'); await nav('Register'); await by('Add a lesson').click(); assert.equal(await p.locator('#addPupil option').filter({hasText:'Iona Brackenmere'}).count(),0);
      await p.getByRole('button',{name:'Close',exact:true}).click(); await p.locator('.hd-avatar').click(); await p.getByRole('menuitem',{name:'Switch view',exact:true}).click(); await p.getByRole('menuitem',{name:/Selene Thornmere-Bramblewood/}).click();
      await nav('Register'); await by('Add a lesson').click(); await p.locator('#addPupil').selectOption({label:'Iona Brackenmere'}); await p.locator('#addStart').fill('11:00'); await by('Add lesson').click(); await by('Iona Brackenmere').waitFor();
      await as('Teacher'); await nav('Timetable'); termTesting=true;
      const fontStyle='html{font-size:200%}body,.local-person-form{font-size:1rem!important}.local-person-form button{font-size:inherit!important}';
      if(scale===200) await p.addStyleTag({content:fontStyle});
      if(width<=390) {
        for (const [sw,sh,activation] of [[width,420,'mouse'],[width,480,'keyboard'],[667,320,'mouse'],[667,320,'keyboard']]) {
          await p.setViewportSize({width:sw,height:sh});
          const activate=async b=>{ if (activation==='mouse') await b.click(); else {await b.focus();await p.keyboard.press('Enter');} };
          const landed=async (id,topId) => {
            await p.waitForFunction(id=>document.activeElement?.id===id,id);
            return p.evaluate(([id,topId])=>{
              const r=document.getElementById(id).getBoundingClientRect();
              const h=document.getElementById(topId).getBoundingClientRect();
              const rail=document.querySelector('.term-actions').getBoundingClientRect();
              return {visible:r.top>=0 && r.bottom<=rail.top && h.top>=0 && h.bottom<=rail.top,top:h.top,y:r.top,bottom:r.bottom,rail:rail.top,scroll:scrollY};
            },[id,topId]);
          };
          const railGeometry=()=> p.locator('.term-actions').evaluate(e=>[...e.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return [r.x,r.y,r.width,r.height];}));
          await activate(by('Change recurring lesson'));
          const controls=await railGeometry();
          assert.ok(Math.abs(controls[0][2]-controls[1][2])<.1);
          assert.ok(Math.abs(controls[1][0]-controls[0][0]-controls[0][2]-8)<.1);
          const entry=await landed('termPupil','termTitle'); assert.ok(entry.visible,JSON.stringify(entry));
          if(shots) await p.screenshot({path:path.join(shots,`entry-${sw}x${sh}-${scale}-${scheme}-${activation}.png`)});
          await p.getByLabel('New lesson day').selectOption('3'); await p.getByLabel('Start',{exact:true}).fill('16:00'); await p.getByLabel('End',{exact:true}).fill('16:25');
          await activate(by('Review change'));
          const review=await landed('termSummaryTitle','termSummaryTitle'); assert.ok(review.visible && review.top<=16,JSON.stringify(review));
          assert.deepEqual(await railGeometry(),controls);
          if(shots) await p.screenshot({path:path.join(shots,`review-${sw}x${sh}-${scale}-${scheme}-${activation}.png`)});
          console.log(`focus landing ${sw}x${sh}/${scale}/${scheme}/${activation} ${JSON.stringify({entry,review,controls})}`);
          await p.getByLabel('End',{exact:true}).fill('16:30'); await by('Review change').waitFor();
          assert.deepEqual(await railGeometry(),controls);
          await by('Cancel').click();
        }
        if(scale===200) {
          await p.setViewportSize({width,height:480});
          await p.evaluate(str=>[...document.querySelectorAll('style')].find(el=>el.textContent===str)?.remove(),fontStyle);
          await by('Change recurring lesson').click();
          await p.waitForFunction(()=>document.activeElement?.id==='termPupil');
          await p.addStyleTag({content:fontStyle});
          await p.waitForFunction(()=>{
            const e=document.getElementById('termPupil'), r=e.getBoundingClientRect();
            return document.activeElement===e && getComputedStyle(e).fontSize==='32px' && r.top>=0 && r.bottom<=document.querySelector('.term-actions').getBoundingClientRect().top;
          });
          if(shots) await p.screenshot({path:path.join(shots,`entry-dynamic-${width}-200-${scheme}.png`)});
          await by('Cancel').click();
        }
        await p.setViewportSize({width,height:950});
      }
      if (width===320) {
        await p.setViewportSize({width,height:420});
        await p.addStyleTag({content:'#term-lesson-form .term-actions button{font-size:34px!important} #term-lesson-form .term-actions button:last-child{font-size:28px!important}'});
        await by('Change recurring lesson').click();
        const railState = async (name) => {
          await by(name).waitFor();
          const data = await p.locator('.term-actions').evaluate(rail=>{
            const b=rail.getBoundingClientRect(); const primary=rail.querySelector('.bigbtn');
            const active=primary.querySelector(':scope > span:not(.is-inactive) .term-label-short');
            const range=document.createRange();range.selectNodeContents(active);const r=[...range.getClientRects()];
            return {label:active.textContent,font:getComputedStyle(primary).fontSize,labelLines:r.length,railHeight:b.height,view:innerHeight,
              rects:[...rail.querySelectorAll('button')].map(e=>{const q=e.getBoundingClientRect();return [q.x,q.y,q.width,q.height]})};
          });
          assert.ok(name.startsWith(data.label)); assert.equal(data.font,'34px'); assert.equal(data.labelLines,1); assert.ok(data.railHeight<0.23*data.view,JSON.stringify(data));
          return data;
        };
        const init=await railState('Review change');
        await p.getByLabel('New lesson day').selectOption('3'); await p.getByLabel('Start',{exact:true}).fill('16:00'); await p.getByLabel('End',{exact:true}).fill('16:25');
        await by('Review change').click();
        const reviewed=await railState('Save recurring change'); assert.deepEqual(reviewed.rects,init.rects);
        assert.ok(await p.locator('#termSummaryTitle').evaluate(e=>document.activeElement===e && e.getBoundingClientRect().top>=0 && e.getBoundingClientRect().bottom<document.querySelector('.term-actions').getBoundingClientRect().top));
        if(shots) await p.screenshot({path:path.join(shots,`rail-320x420-enlarged-${scheme}.png`)});
        await p.getByLabel('End',{exact:true}).fill('16:30');
        const stale=await railState('Review change'); assert.deepEqual(stale.rects,init.rects);
        console.log(`enlarged action labels ${scheme} ${JSON.stringify({init,reviewed,stale})}`);
        await by('Cancel').click();
        await p.evaluate(()=>[...document.querySelectorAll('style')].find(el=>el.textContent.includes('font-size:34px!important'))?.remove());
        await p.setViewportSize({width,height:950});
      }
      await by('Change recurring lesson').click();
      await checkLayout();
      if (scale===200) assert.equal(await p.locator('#termStart').evaluate(e=>getComputedStyle(e).fontSize),'32px');
      assert.match(await p.locator('#termCurrentPattern').innerText(),/Current weekly pattern: (Milo Alderby · )?Saturday, 10:10 - 10:35 · Piano/);
      if (scale===200) await p.locator('#termCurrentPattern').getByText('Milo Alderby ·',{exact:true}).waitFor();
      const capture = name => (width<850 ? p : p.locator('#term-lesson-form')).screenshot({path:path.join(shots,`recurring-${name}-${width}-${scale}-${scheme}.png`)});
      if (shots) {fs.mkdirSync(shots,{recursive:true});await capture('initial');}
      const snap = () => p.evaluate(()=>localStorage.getItem('cms-portal-guest-v1'));
      const lock = () => p.locator('.term-actions button').evaluateAll(nodes=>nodes.map(el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height,r.x+scrollX,r.y+scrollY,scrollY];}));
      const measurements = {};
      const actionShape = async phase => { const all=await lock(); if(phase) measurements[phase]=all; return all.map(([x,y,w,h,dx,dy])=>width>=850?[dx,dy,w,h]:[x,y,w,h]); };
      const unchanged = await actionShape('initial'); const beforeReview = await snap();
      await by('Review change').click(); await p.locator('#termPreview').getByText(/details are unchanged/).waitFor(); assert.equal(await p.locator('#termPreview [role=alert]').count(),0); assert.deepEqual(await actionShape(),unchanged); assert.equal(await snap(),beforeReview);
      await p.getByLabel('End',{exact:true}).fill('09:00'); await by('Review change').click(); await p.locator('#termPreview [role=alert]').getByText(/valid day and time/i).waitFor(); assert.deepEqual(await actionShape('invalid'),unchanged); assert.equal(await snap(),beforeReview);
      await p.getByLabel('Start',{exact:true}).fill('10:45'); await p.getByLabel('End',{exact:true}).fill('11:00'); await by('Review change').click(); await p.locator('#termPreview [role=alert]').getByText(/conflicts/).waitFor(); assert.deepEqual(await actionShape(),unchanged);
      await p.getByLabel('New lesson day').selectOption('5'); await p.getByLabel('Start',{exact:true}).fill('16:00'); await p.getByLabel('End',{exact:true}).fill('16:25');
      await p.getByLabel('Start week').selectOption('fiction-autumn|2026-12-14'); await p.getByLabel('New lesson day').selectOption('3'); await by('Review change').click(); await p.locator('#termPreview').getByText('After: Wednesday 16th December, 16:00 - 16:25 · Piano',{exact:true}).waitFor(); assert.match(await p.locator('#termFrom option:checked').textContent(),/Monday 14th December/);
      assert.equal(await p.locator('#termDetail').count(),0);
      const firstContained = () => p.locator('#termFirstPair').evaluate(e=>{
        const last=e.querySelector('span:last-child'); const rr=last.getBoundingClientRect();
        const review=e.closest('#termPreview'); const save=document.querySelector('.term-actions').getBoundingClientRect();
        const title=document.querySelector('#termFirstLabel').getBoundingClientRect();
        const pair=e.getBoundingClientRect();
        return !e.closest('.term-detail') && title.bottom<=pair.top && pair.top-title.bottom<parseFloat(getComputedStyle(e).fontSize) && review.scrollHeight<=review.clientHeight+1 && (getComputedStyle(document.querySelector('.term-actions')).position==='fixed' || rr.bottom<=save.top);
      });
      assert.ok(await firstContained());
      if (width<850) {
        const noOverlap = () => p.locator('.term-safety').evaluate(e=>{
          e.scrollIntoView({block:'end'}); const r=e.getBoundingClientRect();
          return r.bottom<=document.querySelector('.term-actions').getBoundingClientRect().top && r.top>=0;
        });
        assert.ok(await noOverlap());
        await p.setViewportSize({width,height:520});
        assert.ok(await noOverlap());
        await p.locator('.term-actions button:last-child').focus();
        assert.ok(await p.locator('.term-actions button:last-child').evaluate(e=>document.activeElement===e && e.getBoundingClientRect().bottom<=innerHeight));
        await p.setViewportSize({width,height:950});
        await p.addStyleTag({content:'html:has(#term-lesson-form){--term-safe-bottom:34px}'});
        assert.ok(await noOverlap());
        assert.ok(await p.locator('.term-actions button:last-child').evaluate(e=>innerHeight-e.getBoundingClientRect().bottom>=42));
        await p.evaluate(()=>[...document.querySelectorAll('style')].find(el=>el.textContent.includes('--term-safe-bottom:34px'))?.remove());
      }
      if(width<=420) await p.locator('#termChosenDate').getByText('Autumn 2026 · Monday 14th December',{exact:true}).waitFor();
      if (shots) { if(width<850) await p.locator('.term-safety').evaluate(e=>e.scrollIntoView({block:'end'})); await capture('single'); }
      await p.getByLabel('New lesson day').selectOption('5'); await p.getByLabel('Start week').selectOption('fiction-spring|2027-01-11'); assert.match(await p.locator('#termFrom option:checked').textContent(),/Monday 11th January/);
      const before = await actionShape(); await by('Review change').click();
      await p.locator('#termPreview').getByRole('heading',{name:'First changed lesson for Milo Alderby',exact:true}).waitFor(); assert.deepEqual(await actionShape('reviewed'),before);
      await p.locator('#termPreview').getByText('2 lessons to change',{exact:true}).waitFor();
      await p.locator('#termFirstPair').getByText('After: Friday 15th January, 16:00 - 16:25 · Piano',{exact:true}).waitFor();
      await p.waitForFunction(()=>document.activeElement?.id==='termSummaryTitle');
      assert.ok(await firstContained());
      if(shots) await capture('preview');
      await p.locator('#termSummaryTitle').focus(); await p.keyboard.press('Tab');
      await p.waitForFunction(()=>document.activeElement?.id==='termMoreLabel'); await p.keyboard.press('Enter');
      await p.locator('#termDetail').getByText('After: Friday 29th January, 16:00 - 16:25 · Piano',{exact:true}).waitFor();
      const overflow = await p.locator('#termDetail').evaluate(e=>e.scrollHeight>e.clientHeight+1);
      if (overflow) { await p.keyboard.press('Tab'); await p.waitForFunction(()=>document.activeElement?.id==='termDetail'); await p.keyboard.press('End'); await p.waitForFunction(()=>document.querySelector('#termDetail').scrollTop>0); }
      assert.ok(await firstContained());
      assert.equal(await snap(),beforeReview);
      await p.getByLabel('End',{exact:true}).fill('16:30'); await p.locator('#termPreview').getByText(/Details changed/).waitFor(); assert.equal(await by('Save recurring change').count(),0); assert.deepEqual(await actionShape('stale'),before); assert.equal(await snap(),beforeReview);
      console.log(`action geometry ${width}/${scale}/${scheme} ${JSON.stringify(measurements)}`);
      await p.getByLabel('End',{exact:true}).fill('16:25'); await by('Review change').click(); await by('Save recurring change').focus(); await p.keyboard.press('Enter'); await p.getByText(/Recurring lesson updated on 2 dates/).waitFor(); assert.equal(await p.locator('.term-actions').count(),0); if(width<850) assert.equal(await p.locator('body').evaluate(e=>getComputedStyle(e).paddingBottom),'0px');
      await by('Open the register for Friday 15th January').click(); await p.getByText('16:00 - 16:25',{exact:true}).waitFor();
      await nav('Timetable'); await by('Open the register for Saturday 16th January').click(); assert.equal(await by('Milo Alderby').count(),0);
      await nav('Timetable'); await by('Open the register for Saturday 5th December').click(); await p.getByText('10:10 - 10:35',{exact:true}).first().waitFor();
      await as('Parent'); await nav('Timetable'); await p.getByText('16:00 - 16:25',{exact:false}).first().waitFor();
      assert.deepEqual(errors,[]); assert.deepEqual(blocked,[]); console.log(`PASS Office pupil and teacher ${width}px/${scale}%, persisted and linked, existing teacher isolation, ${target}`); await c.close();
    }
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
