const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const stage = 'https://colourstrings-portal-staging.pages.dev';
const production = 'https://colourstrings-portal.pages.dev';
const base = '/explore/staff/teacher-contacts/';
const root = path.resolve(process.env.PORTAL_CANDIDATE || 'deploy');
const hosted = process.argv.includes('--hosted');
const warmHistory = process.argv.includes('--warm-history');
const shots = process.env.TEACHER_CONTACT_SHOTS;
const mime = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.jpg':'image/jpeg','.svg':'image/svg+xml'};
const entries = {office:'/explore/staff/people/',teacher:'/explore/staff/?role=teacher',parent:'/explore/parents/?role=parent',finance:'/explore/finance/',admissions:'/explore/admissions/'};

(async () => {
  const browser = await chromium.launch(warmHistory ? {ignoreDefaultArgs:['--disable-back-forward-cache']} : undefined);
  try {
    for (const [width, height, theme, scale] of [[320,568,'light',200],[320,568,'dark',200],[360,640,'dark',100],[390,744,'light',100],[1440,900,'dark',100]]) {
      const context = await browser.newContext({viewport:{width,height},hasTouch:width<600,colorScheme:theme,serviceWorkers:'block'});
      const blocked = [], errors = [];
      await context.addInitScript(() => {
        window.contactCachedReturns = 0;
        window.addEventListener('pageshow', event => { if (event.persisted) window.contactCachedReturns++; });
      });
      await context.route('**/*', route => {
        const req = route.request(), u = new URL(req.url());
        if (req.method() !== 'GET' || (u.origin !== stage && (hosted || u.origin !== production))) { blocked.push(req.method()); return route.abort(); }
        if (hosted) return route.continue();
        let file = path.resolve(root, `.${u.pathname}${u.pathname.endsWith('/') ? 'index.html' : ''}`);
        if (!fs.existsSync(file) && /^\/explore\/(?:staff|parents)\//.test(u.pathname) && !path.extname(u.pathname)) file = path.join(root, 'explore', u.pathname.split('/')[2], 'index.html');
        if (!file.startsWith(root+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({status:404});
        return route.fulfill({path:file,contentType:mime[path.extname(file)] || 'application/octet-stream'});
      });
      const page = await context.newPage();
      page.setDefaultTimeout(6000);
      if (scale === 200) await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => document.documentElement.style.setProperty('font-size','200%','important')));
      page.on('pageerror', error => errors.push(error.message));
      const button = name => page.getByRole('button',{name,exact:true});
      const goto = async (route, origin=stage) => assert.equal((await page.goto(origin+route)).status(),200);
      const fit = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true,`horizontal overflow ${width} ${page.url()}`);
      const capture = async name => {
        if (!shots) return;
        fs.mkdirSync(shots,{recursive:true});
        await page.screenshot({path:path.join(shots,`${name}-${width}-${theme}-${scale}.png`)});
      };
      const directory = page.locator('.teacher-contact-list');
      const filter = page.getByRole('combobox',{name:'Instrument or class'});
      const roster = new Map([
        ['Anya Greythorn','Piano'], ['Cleo Fernwick','Violin, Viola'], ['Etta Fenbrook','Kindergarten'],
        ['Idris Bellmere','Flute'], ['Ivo Ashcombe','Guitar'], ['Maren Whitlock','Cello'],
        ['Nell Wrenford','Piano'], ['Oren Fieldwick','Ensemble'], ['Rhea Marlowe','Violin'], ['Seth Dunsmere','Double bass'],
      ]);
      const directoryNames = () => directory.locator('a strong').allTextContents();
      const noOfficeRecord = async () => {
        assert.equal(await page.locator('#teacher-office-record,#teacher-office-pupils,#teacher-office-contact,#teacher-office-parking').count(),0);
        assert.doesNotMatch(await page.locator('.teacher-contact').textContent(),/Milo Alderby|Tess Brookmere|Orin Dalefer|DBS check|2019|Silver Birch Walk|900104|ZZ00 ZAA/);
      };
      await goto(`${base}?from=office&teacher=t-maple`);
      await page.getByRole('link',{name:'Open Office view'}).waitFor();
      await noOfficeRecord();
      assert.equal(await button('Message teacher').count(),0);
      const saved = [];
      let teacherId;
      for (const [role, entry] of Object.entries(entries)) {
        await goto(entry);
        if (role === 'office') {
          await page.locator('.plist .teacher-contact-link').first().waitFor();
          assert.ok(await button('Add teacher').isVisible());
          const inactive = page.locator('.plist .teacher-contact-link').filter({hasText:'Mira Alderwick'});
          assert.equal(await inactive.count(),1);
          assert.match(await inactive.locator('..').innerText(),/Inactive/);
          await inactive.click();
          await page.getByRole('heading',{name:'Mira Alderwick'}).waitFor();
          assert.equal(await page.getByRole('button',{name:'Message teacher'}).count(),0);
          assert.equal(await page.locator('#teacher-office-pupils + p').innerText(),'No current pupils.');
          assert.equal(await page.locator('dt').filter({hasText:'Date of birth'}).locator('..').locator('dd').innerText(),'Not recorded');
          await goto(entry);
          await capture('office-people');
          await page.locator('.plist .teacher-contact-link').filter({hasText:'Nell Wrenford'}).focus();
          await page.keyboard.press('Enter');
        } else {
          await goto(`${base}?from=${role}&teacher=t-ash`);
          await page.getByText('Teacher not found.',{exact:true}).waitFor();
          await noOfficeRecord();
          await goto(entry);
          await button('Menu').click();
          const menu = page.getByRole('dialog',{name:'Menu',exact:true});
          const link = menu.getByRole('link',{name:'Teachers',exact:true});
          await link.click();
          const list = page.locator('.teacher-contact-list');
          await list.waitFor();
          assert.ok(await list.getByRole('link').count() >= 2);
          await fit();
          await capture(`${role}-directory`);
          assert.deepEqual(await directoryNames(),[...roster.keys()]);
          assert.deepEqual(await directory.locator('small').allTextContents(),[...roster.values()]);
          assert.equal(await page.getByRole('status').innerText(),'10 teachers');
          assert.ok((await filter.boundingBox()).height >= 44);
          let row = list.getByRole('link').first();
          if (teacherId) row = list.locator(`a[href$="teacher=${teacherId}"]`);
          assert.ok((await row.boundingBox()).height >= 44);
          await row.click();
        }
        await page.locator('.teacher-contact-email dd').waitFor();
        let id = new URL(page.url()).searchParams.get('teacher');
        if (role === 'teacher' && !await button('Message teacher').count()) {
          await page.getByRole('main').getByRole('link',{name:'Teachers',exact:true}).click();
          await page.locator('.teacher-contact-list').getByRole('link',{name:/^Maren Whitlock/}).click();
          await page.locator('.teacher-contact-email dd').waitFor();
          id = new URL(page.url()).searchParams.get('teacher');
        }
        teacherId = id;
        assert.equal(await page.locator('.teacher-contact-email').first().locator('dt').textContent(),'Email');
        assert.equal(await page.locator('.teacher-contact-email').first().locator('dd').textContent(),`${id}@example.test`);
        if (role === 'office') {
          assert.equal(id,'t-maple');
          await page.getByRole('heading',{name:'Staff record'}).waitFor();
          const facts = Object.fromEntries(await page.locator('.teacher-contact-grid div').evaluateAll(rows=>rows.map(row=>[row.querySelector('dt').textContent,row.querySelector('dd').innerText])));
          assert.deepEqual(facts,{'Staff status':'Active','Started':'14th September 2019','Usual room':'Studio Birch','Roles':'Teacher','DBS status':'Recorded','DBS check date':'20th August 2025','Date of birth':'Not recorded','Mobile':'07700 900104','Address':'14 Silver Birch Walk\nNorthmere\nWestmere\nZZ1 1ZZ','Emergency contact':'Rowan Wrenford\nSibling\n07700 900105','Registration':'ZZ00 ZAA','Make':'Toyota','Model':'Yaris','Colour':'Blue'});
          assert.deepEqual(await page.locator('.teacher-contact-grid time').evaluateAll(times=>times.map(time=>time.dateTime)),['2019-09-14','2025-08-20']);
          assert.deepEqual(await page.locator('section[aria-labelledby="teacher-office-pupils"] li').allTextContents(),['Milo Alderby','Tess Brookmere']);
        } else await noOfficeRecord();
        assert.equal(await page.getByRole('button',{name:'Add teacher',exact:true}).count(),0);
        for (const subject of saved) assert.equal(await page.getByText(subject,{exact:true}).count(),0,'sender thread is not visible from another role');
        const name = await page.getByRole('heading',{level:1}).textContent();
        const wordsFit = await page.getByRole('heading',{level:1}).evaluate(h => {
          const text = h.firstChild;
          return Array.from(h.textContent.matchAll(/\S+/g)).every(word => {
            const range = document.createRange();
            range.setStart(text,word.index);
            range.setEnd(text,word.index+word[0].length);
            return new Set(Array.from(range.getClientRects(), r => r.top)).size === 1;
          });
        });
        assert.ok(wordsFit,`full words in teacher name: ${name}`);
        const action = await button('Message teacher').boundingBox();
        assert.ok(action && action.height>=44 && action.y+action.height<=height,`message button stays in first viewport: ${name} ${width}/${scale}`);
        if (role === 'office') await capture('teacher-contact-profile');
        if (width<600) await button('Message teacher').tap();
        else await button('Message teacher').press('Enter');
        const sender = {office:'Office',teacher:'Nell Wrenford',parent:'Alderby family (Parent)',finance:'Finance',admissions:'Admissions'}[role];
        const parties = page.locator('#teacher-contact-message .teacher-contact-party');
        assert.deepEqual(await parties.allTextContents(),[`To: ${name}`,`From: ${sender}`]);
        const to = parties.nth(0).getByRole('link',{name,exact:true});
        const target = new URL(await to.getAttribute('href'),stage);
        assert.equal(target.origin,stage);
        if (role === 'teacher') {
          assert.equal(target.pathname,`/explore/staff/teachers/${id}`);
          assert.equal(await parties.nth(1).getByRole('link',{name:sender,exact:true}).getAttribute('href'),'/explore/staff/teachers/t-maple');
        } else {
          assert.equal(target.pathname,base);
          assert.equal(target.searchParams.get('from'),role);
          assert.equal(target.searchParams.get('teacher'),id);
          assert.equal(await parties.nth(1).getByRole('link').count(),0);
        }
        if (role === 'teacher') {
          const from = parties.nth(1).getByRole('link',{name:sender,exact:true});
          const subject = page.getByRole('textbox',{name:'Subject',exact:true});
          const focused = async (node) => assert.ok(await node.evaluate(el=>el===document.activeElement));
          if (width<600) {
            const title = page.getByRole('heading',{name,level:1,exact:true});
            await focused(title);
            assert.equal(await title.evaluate(el=>getComputedStyle(el).outlineStyle),'none');
            await page.keyboard.press('Tab'); await focused(to);
            await page.keyboard.press('Tab'); await focused(from);
            await page.keyboard.press('Tab');
          }
          await focused(subject);
          for (const link of [to,from]) {
            const box = await link.boundingBox();
            assert.ok(box.width>=44 && box.height>=44,'Teacher name target is at least 44px square');
            assert.match(await link.evaluate(el=>getComputedStyle(el,'::after').clipPath),/^polygon\(/,'Teacher name keeps its arrow');
            assert.ok(await link.evaluate(el=>{
              const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
              for(let node=walker.nextNode();node;node=walker.nextNode()) {
                for(const word of node.textContent.matchAll(/\S+/g)) {
                  const range=document.createRange();
                  range.setStart(node,word.index); range.setEnd(node,word.index+word[0].length);
                  if(new Set(Array.from(range.getClientRects(),rect=>rect.top)).size!==1) return false;
                }
              }
              return true;
            }), 'A teacher name wraps only between words');
          }
          await fit(); await capture('teacher-directory-compose-party-layout');
        }
        assert.doesNotMatch(await page.locator('#teacher-contact-message').textContent(),/on this device|not be sent|\bdemo\b|\bfictional\b/i);
        assert.equal(await page.locator('[aria-describedby="teacher-contact-local"]').count(),0);
        await noOfficeRecord();
        const body = page.getByRole('textbox',{name:'Message',exact:true});
        const subject = `Directory note from ${role}`;
        await body.fill('Fictional contact message');
        await page.locator('#teacher-contact-draft').getByText('Draft saved',{exact:true}).waitFor();
        await button('Save message').click();
        await page.getByRole('alert').getByText('Add a subject.').waitFor();
        await page.getByRole('textbox',{name:'Subject',exact:true}).fill(subject);
        if (role === 'teacher') {
          const contact = page.url();
          for (const [party,profileName,profileId] of [[to,name,id],[parties.nth(1).getByRole('link',{name:sender,exact:true}),sender,'t-maple']]) {
            const cachedReturns = await page.evaluate(() => window.contactCachedReturns);
            if (width<600) await party.tap(); else await party.press('Enter');
            await page.getByRole('heading',{name:profileName,level:1,exact:true}).waitFor();
            assert.equal(new URL(page.url()).pathname,`/explore/staff/teachers/${profileId}`);
            await button('Back').click();
            await page.waitForURL(contact,{waitUntil:'commit'});
            if (warmHistory) await page.waitForFunction(n=>window.contactCachedReturns===n+1,cachedReturns);
            await page.locator('#teacher-contact-message, [data-contact-act=compose]').first().waitFor();
            if (!await body.isVisible()) {
              const resume=button('Resume draft');
              await resume.waitFor();
              assert.ok(await resume.evaluate(el=>el===document.activeElement),'The cold return focuses Resume draft');
              await resume.click();
            } else assert.ok(await party.evaluate(el=>el===document.activeElement),'The cached return focuses the link used');
            assert.equal(await body.inputValue(),'Fictional contact message');
            assert.equal(await page.getByRole('textbox',{name:'Subject',exact:true}).inputValue(),subject);
          }
        }
        await fit();
        if (role === 'office') await capture('teacher-contact-compose');
        await page.reload();
        await button('Resume draft').click();
        assert.equal(await body.inputValue(),'Fictional contact message');
        assert.deepEqual(await parties.allTextContents(),[`To: ${name}`,`From: ${sender}`]);
        await button('Save message').click();
        await page.getByRole('status').getByText('Message saved.',{exact:true}).waitFor();
        await page.getByRole('heading',{name:subject,exact:true}).waitFor();
        saved.push(subject);
        await fit();
      }
      await goto(`${base}?from=parent&teaches=old-value`);
      await directory.waitFor();
      assert.equal(await filter.inputValue(),'');
      assert.deepEqual(await directoryNames(),[...roster.keys()]);
      await filter.focus();
      await filter.selectOption('Violin');
      assert.equal(await filter.evaluate(e=>e===document.activeElement),true);
      assert.deepEqual(await directoryNames(),['Cleo Fernwick','Rhea Marlowe']);
      await filter.selectOption('Viola');
      assert.deepEqual(await directoryNames(),['Cleo Fernwick']);
      assert.equal(await page.getByRole('status').innerText(),'1 teacher');
      await filter.selectOption('Kindergarten');
      assert.deepEqual(await directoryNames(),['Etta Fenbrook']);
      await capture('teacher-directory-filtered');
      await directory.getByRole('link').click();
      await page.getByRole('heading',{name:'Etta Fenbrook'}).waitFor();
      assert.equal(new URL(page.url()).searchParams.get('teaches'),'Kindergarten');
      await page.goBack();
      assert.equal(await filter.inputValue(),'Kindergarten');
      await directory.getByRole('link').click();
      // The desktop Portal shortcut and this filtered Back link share a label.
      await page.getByRole('main').getByRole('link',{name:'Teachers',exact:true}).click();
      assert.equal(await filter.inputValue(),'Kindergarten');
      assert.equal(await directory.getByRole('link').evaluate(e=>e===document.activeElement),true);
      await page.reload();
      assert.equal(await filter.inputValue(),'Kindergarten');
      await filter.selectOption('');
      assert.equal(new URL(page.url()).searchParams.has('teaches'),false);
      assert.deepEqual(await directoryNames(),[...roster.keys()]);
      await fit();
      const data = await page.evaluate(() => JSON.parse(localStorage.getItem('cms-portal-guest-v1')));
      const contacts = data.colleagueConversations.filter(t => saved.includes(t.subject));
      assert.equal(contacts.length,saved.length);
      assert.ok(contacts.every(t=>!Object.hasOwn(t,'familyId')&&!Object.hasOwn(t,'pupilIds')));
      assert.equal(data.emails.some(e=>saved.includes(e.subject)),false);
      assert.equal(new Set(contacts.map(t=>t.sender)).size,saved.length);
      const fromTeacher = contacts.find(t=>t.subject==='Directory note from teacher');
      await goto('/explore/staff/messages');
      await page.getByText(fromTeacher.subject,{exact:true}).waitFor();
      if (width===1440) {
        await goto(`${base}?from=office&teacher=t-maple`);
        await noOfficeRecord();
        await goto('/explore/staff/?role=office');
        await page.waitForFunction(() => JSON.parse(localStorage.getItem('cms-portal-guest-v1-session-staff')).role === 'office');
        await goto(`${base}?from=office&teacher=t-yew`);
        assert.equal(await page.locator('dt').filter({hasText:'DBS status'}).locator('..').locator('dd').innerText(),'Not recorded');
        await page.getByText('No current pupils.',{exact:true}).waitFor();
        // An old slot alone does not make a pupil current; only this test adds it.
        await page.evaluate(()=>{
          const key='cms-portal-guest-v1', state=JSON.parse(localStorage.getItem(key));
          state.slots.push({id:'old-pupil-test',teacherId:'t-maple',date:'2022-01-15',time:'10:00',title:'Fictional Former Pupil',kind:'instrument',pupilId:'former-pupil-test'});
          localStorage.setItem(key,JSON.stringify(state));
        });
        await goto(`${base}?from=office&teacher=t-maple`);
        await page.getByRole('heading',{name:'Current pupils',exact:true}).waitFor();
        assert.deepEqual(await page.locator('section[aria-labelledby="teacher-office-pupils"] li').allTextContents(),['Milo Alderby','Tess Brookmere']);
        const office = await context.newPage();
        await office.goto(stage+entries.teacher);
        await office.waitForFunction(() => JSON.parse(localStorage.getItem('cms-portal-guest-v1-session-staff')).role === 'teacher');
        await page.getByRole('link',{name:'Open Office view',exact:true}).waitFor();
        await noOfficeRecord();
        await office.close();
        await goto(`${base}?from=teacher&teacher=t-elm`);
        await button('Message teacher').click();
        const subjectField = page.getByRole('textbox',{name:'Subject',exact:true});
        const bodyField = page.getByRole('textbox',{name:'Message',exact:true});
        await subjectField.fill('Draft stays with Nell');
        await bodyField.fill('Fictional two-tab draft');
        const other = await context.newPage();
        other.on('pageerror', error => errors.push(error.message));
        await other.goto(stage+entries.teacher);
        await other.getByRole('button',{name:'Switch view',exact:true}).click();
        await other.getByRole('menuitem',{name:'Switch view',exact:true}).click();
        await other.getByRole('menuitem',{name:/^Idris Bellmere/}).click();
        await other.waitForFunction(() => JSON.parse(localStorage.getItem('cms-portal-guest-v1-session-staff')).userId === 't-oak');
        assert.equal(await page.locator('.teacher-contact-party').nth(1).textContent(),'From: Nell Wrenford');
        await button('Save message').click();
        await page.getByRole('alert').getByText('Your Portal view or recipient changed. Close this message and reopen it.',{exact:true}).waitFor();
        assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('cms-portal-guest-v1')).colleagueConversations.some(t => t.subject==='Draft stays with Nell')),false);
        await button('Close').click();
        await button('Message teacher').click();
        assert.equal(await subjectField.inputValue(),'');
        assert.equal(await page.locator('.teacher-contact-party').nth(1).textContent(),'From: Idris Bellmere');
        await other.getByRole('button',{name:'Switch view',exact:true}).click();
        await other.getByRole('menuitem',{name:'Switch view',exact:true}).click();
        await other.getByRole('menuitem',{name:/^Nell Wrenford/}).click();
        await other.waitForFunction(() => JSON.parse(localStorage.getItem('cms-portal-guest-v1-session-staff')).userId === 't-maple');
        await button('Close').click();
        await button('Resume draft').click();
        assert.equal(await subjectField.inputValue(),'Draft stays with Nell');
        await page.evaluate(() => history.replaceState(null,'',location.pathname+'?from=teacher&teacher=t-oak'));
        await button('Save message').click();
        await page.getByRole('alert').getByText('Your Portal view or recipient changed. Close this message and reopen it.',{exact:true}).waitFor();
        assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('cms-portal-guest-v1')).colleagueConversations.some(t => t.subject==='Draft stays with Nell')),false);
        await other.close();
        await goto('/explore/staff/?role=office');
        await goto(entries.office);
        await button('Add teacher').click();
        await page.getByRole('textbox',{name:'Full name'}).fill('Ada Fenlake');
        await page.getByRole('combobox',{name:'Department'}).selectOption('Violin/Viola');
        await page.getByRole('textbox',{name:'Usual room (optional)'}).fill('Studio Linden');
        await button('Save teacher').click();
        const localLink = page.locator('.plist .teacher-contact-link').filter({hasText:'Ada Fenlake'});
        await localLink.waitFor();
        const localId = new URL(await localLink.getAttribute('href'),stage).searchParams.get('teacher');
        await button('Add pupil').click();
        await page.getByRole('textbox',{name:'Full name'}).fill('Ari Vale');
        await page.getByRole('combobox',{name:'Teacher',exact:true}).selectOption(localId);
        await button('Save pupil').click();
        await localLink.click();
        await page.getByText('Ari Vale',{exact:true}).waitFor();
        assert.equal(await page.locator('.teacher-contact-email').count(),0);
        const expectedLocal = {'Staff status':'Active','Usual room':'Studio Linden','Roles':'Teacher','Date of birth':'Not recorded','DBS status':'Not recorded','Registration':'Not recorded'};
        for (const [label,value] of Object.entries(expectedLocal)) assert.equal(await page.getByText(label,{exact:true}).locator('..').locator('dd').innerText(),value);
        await page.getByRole('main').getByRole('link',{name:'Teachers',exact:true}).click();
        await filter.selectOption('Viola');
        assert.deepEqual(await directoryNames(),['Ada Fenlake','Cleo Fernwick']);
        await goto(`${base}?from=parent&teacher=${localId}`);
        await page.getByRole('heading',{name:'Ada Fenlake'}).waitFor();
        assert.equal(await page.getByText('Ari Vale',{exact:true}).count(),0);
      }
      await goto(base+'?from=parent&teacher=not-a-teacher');
      await page.getByRole('status').getByText('Teacher not found.').waitFor();
      if (!hosted) {
        await goto(base+'?from=finance', production);
        assert.equal(await page.locator('.teacher-contact').count(),0);
      }
      assert.deepEqual(blocked,[]);
      assert.deepEqual(errors,[]);
      await context.close();
      console.log(`PASS teacher contacts ${width}×${height} ${theme} ${scale}%: five views, teaching-area filter, Office-only records, scoped drafts and no delivery`);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
