const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const origin = 'https://colourstrings-portal-staging.pages.dev';
const root = path.resolve('deploy');
const hosted = process.argv.includes('--hosted');
const shots = process.env.PERSON_PROFILE_SHOTS;
const rewrites = hosted ? [] : fs.readFileSync(path.join(root,'_redirects'),'utf8').split(/\r?\n/).map(l=>l.trim().split(/\s+/)).filter(([from,to,status])=>from.startsWith('/explore/') && to?.startsWith('/explore/') && status==='200');
const mime = {'.html':'text/html','.css':'text/css','.js':'application/javascript','.json':'application/json','.svg':'image/svg+xml','.jpg':'image/jpeg'};

(async () => {
  const browser = await chromium.launch();
  try {
    for (const [width, height, theme, scale] of [[390,844,'dark',100],[320,568,'light',100],[320,568,'dark',200],[390,844,'light',200],[1440,900,'light',100]]) {
      const ctx = await browser.newContext({viewport:{width,height},hasTouch:width<600,colorScheme:theme,serviceWorkers:'block'});
      try {
        await ctx.route('**/*', route => {
          const request = route.request(), url = new URL(request.url());
          assert.equal(request.method(),'GET');
          if (url.origin !== origin) return route.abort();
          if (hosted) return route.continue();
          const pathname = url.pathname.endsWith('/') ? url.pathname+'index.html' : url.pathname;
          let file = path.resolve(root,'.'+pathname);
          if (!file.startsWith(root+path.sep)) return route.fulfill({status:404});
          if (!fs.existsSync(file)) {
            const rule = rewrites.find(([from]) => from.endsWith('*') ? url.pathname.startsWith(from.slice(0,-1)) : url.pathname===from);
            if (rule) file = path.resolve(root,'.'+(rule[1].endsWith('/') ? rule[1]+'index.html' : rule[1]));
          }
          if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({status:404});
          return route.fulfill({path:file,contentType:mime[path.extname(file)] || 'application/octet-stream'});
        });
        if(scale===200) await ctx.addInitScript(() => document.addEventListener('DOMContentLoaded',()=>document.documentElement.style.setProperty('font-size','200%','important')));
        const p = await ctx.newPage(); p.setDefaultTimeout(6000);
        const problems = []; p.on('pageerror',e=>problems.push(e.message));
        const go = async name => assert.equal((await p.goto(origin+name)).status(),200);
        const heading = name => p.getByRole('heading',{level:1,name,exact:true});
        const back = () => p.getByRole('button',{name:'Back',exact:true}).click();
        const focused = async locator => p.waitForFunction(el=>el===document.activeElement,await locator.elementHandle());
        const fit = async () => assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),'No sideways scrolling');
        const shot = async name => { if (shots) { fs.mkdirSync(shots,{recursive:true}); await p.screenshot({path:path.join(shots,`${name}-${width}-${theme}-${scale}.png`)}); } };
        await go('/explore/staff/?role=office');
        await p.locator('.hd-avatar').waitFor();
        const unfinished = p.locator('.ogrid .card').filter({has:p.getByText('Registers still to finish',{exact:true})});
        const nellHome = unfinished.getByRole('link',{name:'Nell Wrenford',exact:true});
        const idrisHome = unfinished.getByRole('link',{name:'Idris Bellmere',exact:true});
        await nellHome.scrollIntoViewIfNeeded(); await fit(); await shot('office-home-teacher-links');
        for (const [trigger,teacher] of [[nellHome,'Nell Wrenford'],[idrisHome,'Idris Bellmere']]) {
          await trigger.scrollIntoViewIfNeeded();
          const restoreY = await p.evaluate(()=>scrollY);
          await trigger.press('Enter'); await focused(heading(teacher));
          await p.getByRole('heading',{name:'Staff record'}).waitFor();
          await back(); await focused(trigger);
          assert.equal(await p.evaluate(()=>scrollY),restoreY);
          await unfinished.getByRole('button',{name:'Open registers'}).waitFor();
        }
        await go('/explore/staff/registers');
        await p.locator('#fTeacher').selectOption('t-oak');
        const result = p.locator('.dash').getByRole('link',{name:'Idris Bellmere',exact:true});
        await result.waitFor();
        await p.locator('#eTeacher').selectOption('t-maple');
        const selected = p.getByRole('link',{name:'Profile: Nell Wrenford',exact:true});
        await selected.waitFor(); await fit(); await shot('registers-with-links');
        await result.press('Enter'); await focused(heading('Idris Bellmere'));
        await p.getByRole('heading',{name:'Staff record'}).waitFor();
        assert.equal(await p.locator('.teacher-contact-grid dt').filter({hasText:'Date of birth'}).locator('..').locator('dd').innerText(),'Not recorded');
        await fit(); await shot('office-teacher');
        await back(); await focused(result);
        assert.equal(await p.locator('#fTeacher').inputValue(),'t-oak');
        assert.equal(await p.locator('#eTeacher').inputValue(),'t-maple');
        await selected.click(); await heading('Nell Wrenford').waitFor();
        const pupilLink = p.locator('[aria-labelledby="teacher-office-pupils"]').getByRole('link',{name:'Milo Alderby',exact:true});
        await pupilLink.click(); await focused(heading('Milo Alderby')); await fit();
        const fitsWords = await p.locator('.profile-facts dd').evaluateAll(items=>items.every(el=>[...el.textContent.matchAll(/\S+/g)].every(word=>{
          const range = new Range(); range.setStart(el.firstChild,word.index); range.setEnd(el.firstChild,word.index+word[0].length);
          return range.getClientRects().length===1;
        })));
        assert.ok(fitsWords,'Pupil facts must not wrap words into individual letters');
        await shot('office-pupil');
        await back(); await focused(pupilLink);
        await p.goBack(); await focused(selected);
        assert.equal(await p.locator('#fTeacher').inputValue(),'t-oak');
        await go('/explore/staff/teacher-contacts/?from=office&teacher=t-oak');
        const staffGrid = p.locator('#teacher-office-record + .teacher-contact-grid');
        await staffGrid.waitFor();
        const grid = await staffGrid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
        assert.ok(scale===200 || width<360 ? grid===1 : grid>=2, `Expected responsive columns, got ${grid}`);
        await fit(); await shot('directory-staff-record');
        const directoryPupil = p.locator('[data-record-pupil]').first();
        const directoryPupilName = await directoryPupil.innerText();
        const otherPupilPath = await directoryPupil.getAttribute('href');
        await directoryPupil.click(); await focused(heading(directoryPupilName));
        await back(); await focused(directoryPupil);
        assert.match(new URL(p.url()).search,/teacher=t-oak/);
        await go('/explore/staff/?role=teacher');
        await p.locator('.hd-avatar').waitFor();
        await go('/explore/staff/teachers/t-oak');
        await heading('Idris Bellmere').waitFor();
        assert.equal(await p.locator('#teacher-office-record,#teacher-office-contact,#teacher-office-parking,#teacher-office-pupils').count(),0);
        await go(otherPupilPath); await heading('Profile unavailable').waitFor();
        await go('/explore/parents/?role=parent');
        const parentLink = p.locator('h2.pagetitle a.person-link');
        await parentLink.waitFor(); const parentName = await parentLink.innerText();
        await parentLink.click(); await focused(heading(parentName)); await fit(); await shot('parent-profile');
        const child = p.locator('.family-profile [data-act="pupilopen"]').first();
        const childName = await child.innerText(); await child.click(); await focused(heading(childName));
        assert.equal(await p.locator('#teacher-office-contact,#teacher-office-record,.pp-note').count(),0);
        await shot('family-pupil'); await back(); await focused(child); await back(); await focused(parentLink);
        await go(otherPupilPath.replace('/staff/','/parents/'));
        await heading('Profile unavailable').waitFor(); await back(); await parentLink.waitFor();
        assert.equal(new URL(p.url()).pathname,'/explore/parents/');
        const directCarer = await parentLink.getAttribute('href');
        await go(directCarer); await heading(parentName).waitFor();
        const directPupil = await p.locator('.family-profile [data-act="pupilopen"]').first().getAttribute('href');
        await go(directPupil); await heading(childName).waitFor();
        await go('/explore/parents/messages');
        await p.getByRole('button',{name:'New message',exact:true}).click();
        await p.locator('#pnTeacher').selectOption('t-maple');
        const recipient = p.locator('#pnTeacherProfile').getByRole('link',{name:'Profile: Nell Wrenford'});
        await p.locator('#pnSubj').fill('About a lesson');
        await p.locator('#pnBody').fill('This stays a draft.');
        await recipient.click(); await focused(heading('Nell Wrenford'));
        await back(); await focused(recipient);
        assert.equal(await p.locator('#pnTeacher').inputValue(),'t-maple');
        assert.equal(await p.locator('#pnBody').inputValue(),'This stays a draft.');
        await go('/explore/staff/carers/no-such-carer'); await heading('Profile unavailable').waitFor();
        assert.deepEqual(problems,[]);
        console.log(`PASS person profiles ${width}px ${theme} ${scale}%: exact names, history, focus, role boundaries and responsive columns`);
      } finally { await ctx.close(); }
    }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});
