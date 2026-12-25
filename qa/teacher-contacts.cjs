const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const stage = 'https://colourstrings-portal-staging.pages.dev';
const production = 'https://colourstrings-portal.pages.dev';
const base = '/explore/staff/teacher-contacts/';
const root = path.resolve(process.env.PORTAL_CANDIDATE || 'deploy');
const hosted = process.argv.includes('--hosted');
const shots = process.env.TEACHER_CONTACT_SHOTS;
const mime = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.jpg':'image/jpeg','.svg':'image/svg+xml'};
const entries = {office:'/explore/staff/people/',teacher:'/explore/staff/?role=teacher',parent:'/explore/parents/?role=parent',finance:'/explore/finance/',admissions:'/explore/admissions/'};

(async () => {
  const browser = await chromium.launch();
  try {
    for (const [width, height, theme, scale] of [[320,568,'light',200],[320,568,'dark',200],[360,640,'dark',100],[390,744,'light',100],[1440,900,'dark',100]]) {
      const context = await browser.newContext({viewport:{width,height},hasTouch:width<600,colorScheme:theme,serviceWorkers:'block'});
      const blocked = [], errors = [];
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
      await goto(`${base}?from=office&teacher=t-maple`);
      await button('Message teacher').waitFor();
      const saved = [];
      let teacherId;
      for (const [role, entry] of Object.entries(entries)) {
        await goto(entry);
        if (role === 'office') {
          await page.locator('.plist .teacher-contact-link').first().waitFor();
          assert.ok(await button('Add teacher').isVisible());
          await capture('office-people');
          await page.locator('.plist .teacher-contact-link').first().focus();
          await page.keyboard.press('Enter');
        } else {
          await button('Menu').click();
          const menu = page.getByRole('dialog',{name:'Menu',exact:true});
          const link = menu.getByRole('link',{name:'Teachers',exact:true});
          for (let i=0;i<10 && !await link.isVisible();i++) await menu.getByRole('button',{name:'Next menu page'}).click();
          await link.click();
          const list = page.locator('.teacher-contact-list');
          await list.waitFor();
          assert.ok(await list.getByRole('link').count() >= 2);
          await fit();
          await capture(`${role}-directory`);
          let row = list.getByRole('link').first();
          if (teacherId) row = list.locator(`a[href$="teacher=${teacherId}"]`);
          assert.ok((await row.boundingBox()).height >= 44);
          await row.click();
        }
        await page.locator('.teacher-contact-facts dd').waitFor();
        let id = new URL(page.url()).searchParams.get('teacher');
        if (role === 'teacher' && !await button('Message teacher').count()) {
          await page.getByRole('link',{name:'Teachers',exact:true}).click();
          await page.locator('.teacher-contact-list li').last().getByRole('link').click();
          await page.locator('.teacher-contact-facts dd').waitFor();
          id = new URL(page.url()).searchParams.get('teacher');
        }
        teacherId = id;
        assert.equal(await page.locator('.teacher-contact-facts dd').textContent(),`${id}@example.test`);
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
        await button('Message teacher').click();
        assert.equal(await page.locator('#teacher-contact-message > p').first().innerText(),`To: ${name}`);
        await page.getByText('This message stays on this device. It will not be sent.',{exact:true}).waitFor();
        const body = page.getByRole('textbox',{name:'Message',exact:true});
        const subject = `Directory note from ${role}`;
        await body.fill('Fictional contact message');
        await button('Save message').click();
        await page.getByRole('alert').getByText('Add a subject.').waitFor();
        await page.getByRole('textbox',{name:'Subject',exact:true}).fill(subject);
        await fit();
        if (role === 'office') await capture('teacher-contact-compose');
        await page.reload();
        await button('Resume draft').click();
        assert.equal(await body.inputValue(),'Fictional contact message');
        await button('Save message').click();
        await page.getByRole('status').getByText('Nothing was sent.',{exact:false}).waitFor();
        await page.getByRole('heading',{name:subject,exact:true}).waitFor();
        saved.push(subject);
        await fit();
      }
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
        await button('Save message').click();
        await page.getByRole('alert').getByText('Your Portal view or recipient changed. Close this message and reopen it.',{exact:true}).waitFor();
        assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('cms-portal-guest-v1')).colleagueConversations.some(t => t.subject==='Draft stays with Nell')),false);
        await button('Close').click();
        await button('Message teacher').click();
        assert.equal(await subjectField.inputValue(),'');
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
      console.log(`PASS teacher contacts ${width}×${height} ${theme} ${scale}%: five views, scoped drafts, shared Messages and no delivery`);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
