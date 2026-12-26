const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const origin = 'https://colourstrings-portal-staging.pages.dev';
const root = path.resolve('deploy');
const hosted = process.argv.includes('--hosted');
const warmHistory = process.argv.includes('--warm-history');
const shots = process.env.PERSON_PROFILE_SHOTS;
const rewrites = hosted ? [] : fs.readFileSync(path.join(root,'_redirects'),'utf8').split(/\r?\n/).map(l=>l.trim().split(/\s+/)).filter(([from,to,status])=>from.startsWith('/explore/') && to?.startsWith('/explore/') && status==='200');
const mime = {'.html':'text/html','.css':'text/css','.js':'application/javascript','.json':'application/json','.svg':'image/svg+xml','.jpg':'image/jpeg'};

(async () => {
  const browser = await chromium.launch(warmHistory
    ? {ignoreDefaultArgs:['--disable-back-forward-cache']}
    : {args:['--disable-back-forward-cache']});
  try {
    for (const [width, height, theme, scale] of [[390,844,'dark',100],[320,568,'light',100],[320,568,'dark',200],[390,844,'light',200],[1440,900,'light',100]].filter(([width])=>!process.env.PERSON_PROFILE_WIDTH || width===Number(process.env.PERSON_PROFILE_WIDTH))) {
      const ctx = await browser.newContext({viewport:{width,height},hasTouch:width<600,colorScheme:theme,serviceWorkers:'block'});
      try {
        await ctx.addInitScript(() => {
          window.profileCachedReturns = 0;
          window.addEventListener('pageshow', event => { if (event.persisted) window.profileCachedReturns++; });
        });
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
        const arrowLink = async (locator,pseudo='::after') => {
          await locator.waitFor();
          await locator.hover();
          const [rest,icon,width]=await locator.evaluate((el,pseudo)=>[getComputedStyle(el).textDecorationLine,getComputedStyle(el,pseudo).clipPath,parseFloat(getComputedStyle(el,pseudo).width)],pseudo);
          assert.equal(rest,'none');
          assert.match(icon,/^polygon\(/);
          assert.ok(width>=8,`Arrow cue is missing or too small: ${width}`);
        };
        const rightActionIcon = async locator => {
          await locator.waitFor();
          const info=await locator.evaluate(el=>{
            const label=el.querySelector('span'), svg=el.querySelector('svg');
            if(!label||!svg)return null;
            const a=el.getBoundingClientRect(),t=label.getBoundingClientRect(),i=svg.getBoundingClientRect();
            return {width:a.width,height:a.height,labelEnd:t.right,iconStart:i.left,iconEnd:i.right,edge:a.right,iconWidth:i.width,hidden:svg.getAttribute('aria-hidden'),path:svg.querySelector('path').getAttribute('d')};
          });
          assert.ok(info && info.width>=44 && info.height>=44 && info.labelEnd<=info.iconStart && info.iconEnd<=info.edge && info.iconWidth>=18);
          assert.equal(info.hidden,'true');
          return info.path;
        };
        const shot = async name => { if (shots) { fs.mkdirSync(shots,{recursive:true}); await p.screenshot({path:path.join(shots,`${name}-${width}-${theme}-${scale}.png`)}); } };
        const openSearch = async () => {
          await p.getByRole('button',{name:'Search',exact:true}).click();
          const dialog = p.locator('#portal-search[open]');
          const input = dialog.locator('#portal-query');
          await focused(input);
          await dialog.getByRole('listbox',{name:'Suggested pages'}).waitFor();
          assert.ok((await dialog.locator('.sg-hint').allTextContents()).every(hint => hint === 'Page'));
          return {dialog,input};
        };
        const findProfile = async (name,role,query,keyboard=false) => {
          const {dialog,input}=await openSearch();
          await input.fill(query);
          const option = dialog.getByRole('option',{name:`${name} ${role}`,exact:true});
          await option.waitFor(); await fit(); await shot(`${role.toLowerCase()}-search-match`);
          const bounds=await option.boundingBox(); assert.ok(bounds.width>=44 && bounds.height>=44);
          if(keyboard){
            await input.press('ArrowDown'); assert.equal(await option.getAttribute('aria-selected'),'true');
            await input.press('Enter');
          } else await option.click();
          await focused(heading(name));
          assert.equal(await p.locator('#teacher-office-record,#teacher-office-contact,#teacher-office-parking,#teacher-office-pupils').count(),0);
          if (name === 'Maren Whitlock') {
            const contact = p.getByRole('region',{name:'Teaching and contact',exact:true});
            await contact.getByText('Cello',{exact:true}).waitFor();
            await contact.getByText('t-alder@example.test',{exact:true}).waitFor();
            const details = contact.getByRole('link',{name:'Contact details',exact:true});
            const box = await details.boundingBox();
            assert.ok(box && box.width >= 44 && box.height >= 44);
            assert.equal(await details.evaluate(el=>getComputedStyle(el).textDecorationLine),'none');
            await fit(); await shot('teacher-search-profile');
            if (width===320 && scale===200) {
              const email = contact.locator('.teacher-profile-email');
              const wrapping = await email.evaluate(dd=>{
                const bounds=dd.getBoundingClientRect(), pieces=[...dd.children].map(p=>{
                  const range=document.createRange();range.selectNodeContents(p);
                  return [...range.getClientRects()].filter(r=>r.width>0).map(r=>({top:r.top,left:r.left,right:r.right}));
                });
                return {lines:pieces.map(rs=>rs.length),stacked:pieces[1][0].top>pieces[0][0].top,clipped:pieces.flat().some(r=>r.left<bounds.left-.5||r.right>bounds.right+.5)};
              });
              assert.deepEqual(wrapping,{lines:[1,1],stacked:true,clipped:false});
              assert.ok(box.y+box.height>height,'This viewport must exercise scroll-to-contact');
              const before = await p.evaluate(()=>scrollY);
              await details.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
              assert.ok(await p.evaluate(()=>scrollY)>before,'The profile should scroll to the contact action');
              const visible=await details.boundingBox();
              assert.ok(visible && visible.y>=0 && visible.y+visible.height<=height,'Contact details should be fully visible after scrolling');
              await shot('teacher-search-profile-contact-in-view');
            }
          }
          await back(); await focused(option); assert.equal(await input.inputValue(),query);
          await dialog.getByRole('button',{name:'Close',exact:true}).click();
          await focused(p.getByRole('button',{name:'Search',exact:true}));
        };
        const expectHiddenName = async name => {
          const {dialog,input}=await openSearch(); await input.fill(name);
          await dialog.getByText('No results',{exact:true}).waitFor();
          assert.equal(await dialog.getByRole('option').count(),0);
          await input.press('Escape'); await dialog.waitFor({state:'detached'});
        };
        await go('/explore/staff/?role=office');
        await p.locator('.hd-avatar').waitFor();
        const unfinished = p.locator('.ogrid .card').filter({has:p.getByText('Registers still to finish',{exact:true})});
        const nellHome = unfinished.getByRole('link',{name:'Nell Wrenford',exact:true});
        const idrisHome = unfinished.getByRole('link',{name:'Idris Bellmere',exact:true});
        await nellHome.scrollIntoViewIfNeeded(); await fit(); await shot('office-home-teacher-links');
        if(width===390 && scale===100){
          // The rich-link target must contain its entire label, even for
          // pasted URLs ending in a nonbreaking space in a narrow message.
          const wrapped=await p.evaluate(()=>{
            const container=document.createElement('div');
            container.style.cssText='position:absolute;left:0;top:0;overflow:hidden;z-index:10;';
            document.body.append(container);
            try {
              for (const className of ['msg-body','msg-t','rte']) for (const href of ['https://example.test/','mailto:policy@example.test']) {
                container.className=className;
                container.style.font='16px/22px Arial';
                const link=document.createElement('a');
                link.href=href;container.replaceChildren(link);
                for (const label of ['Read the school policy','https://example.test/reallylongschoolinformationlink']) for (const suffix of ['', ' ', '\u00a0']) {
                  link.textContent=label+suffix;
                  for(let width=150;width<=190;width++){
                    container.style.width=`${width}px`;
                    const target=link.getBoundingClientRect(), style=getComputedStyle(link);
                    const range=new Range();range.selectNodeContents(link);
                    const text=range.getBoundingClientRect();
                    if (target.height<44 || target.right>container.getBoundingClientRect().right+.5 || text.right>target.right+.5 || text.bottom>target.bottom+.5 || style.textDecorationLine!=='none' || style.borderRightStyle!=='solid' || getComputedStyle(link,'::after').content!=='none') {
                      return {className,width,href,label,suffix};
                    }
                  }
                }
              }
              return null;
            } finally { container.remove(); }
          });
          assert.equal(wrapped,null,`Outlined link must contain its text and fit: ${JSON.stringify(wrapped)}`);
        }
        for (const [trigger,teacher] of [[nellHome,'Nell Wrenford'],[idrisHome,'Idris Bellmere']]) {
          await trigger.scrollIntoViewIfNeeded();
          const restoreY = await p.evaluate(()=>scrollY);
          await trigger.press('Enter'); await focused(heading(teacher));
          await p.getByRole('heading',{name:'Staff record'}).waitFor();
          await back(); await focused(trigger);
          assert.equal(await p.evaluate(()=>scrollY),restoreY);
          await unfinished.getByRole('button',{name:'Open registers'}).waitFor();
        }
        const roomsTarget = await p.locator('#portal-menu nav').getByRole('link',{name:'Rooms',exact:true,includeHidden:true}).getAttribute('href');
        await go(roomsTarget);
        const roomLink=p.locator('.roomrow').getByRole('link',{name:'Nell Wrenford',exact:true});
        const roomField=p.getByRole('textbox',{name:'Room for Nell Wrenford',exact:true});
        await roomLink.hover(); await fit(); await shot('office-rooms-links');
        const assignments=p.getByRole('list',{name:'Room assignments'});
        await p.getByRole('heading',{name:'Room assignments',exact:true}).waitFor();
        assert.ok(await assignments.getByRole('listitem').count()>=6);
        assert.equal(await roomLink.evaluate(a=>getComputedStyle(a).textDecorationLine),'none');
        await p.evaluate(()=>document.fonts.ready);
        const links=await assignments.getByRole('link').evaluateAll(anchors=>anchors.map(a=>({arrow:getComputedStyle(a,'::after').display,decorative:a.querySelector('.person-link-arrow')!==null})));
        assert.ok(links.length>=6&&links.every(a=>a.arrow==='none'&&!a.decorative),'Room teacher profile links have no arrows');
        if(scale===100){
          for(const phoneWidth of width===390?[390,360]:[width]){
            if(width===390)await p.setViewportSize({width:phoneWidth,height});
            const clipped=await p.locator('.roomrow:visible:has(.room-expectation)').evaluateAll(rows=>rows.map(row=>{
              const hint=row.querySelector('.room-placeholder'), cue=row.querySelector('.room-expectation');
              const a=document.createRange();a.selectNode(hint.firstChild);
              const roomText=[...a.getClientRects()].filter(r=>r.width>0);
              const {top,bottom,right}=cue.getBoundingClientRect(), field=hint.previousElementSibling.getBoundingClientRect();
              const teacher=row.querySelector('.room-name .person-link');
              const t=document.createRange();t.selectNodeContents(teacher);
              const teacherText=[...t.getClientRects()].filter(r=>r.width>0);
              const roomFits=roomText.length===1&&roomText[0].top<bottom&&roomText[0].bottom>top&&right<=field.right;
              return {teacher:teacher.textContent,room:hint.textContent,fits:roomFits&&teacherText.length===1};
            }));
            assert.ok(clipped.length>=6,'Expected room regression must test populated fixtures');
            assert.deepEqual(clipped.filter(row=>!row.fits),[],`Full names and room hints should fit on one line at ${phoneWidth}px and normal text size`);
            if(phoneWidth===360||phoneWidth===390){
              const save=p.getByRole('button',{name:'Save',exact:true});
              assert.ok(await save.evaluate(b=>b.getBoundingClientRect().bottom<=innerHeight),'Compact Rooms keeps Save visible on an ordinary phone');
            }
          }
          if(width===390)await p.setViewportSize({width,height});
        }
        assert.ok((await roomLink.boundingBox()).height>=44);
        // Test the layout by the actual editor width and root text size, not device names.
        const roomLayout=await roomField.evaluate(input=>{
          const row=input.closest('.roomrow'), editor=input.closest('.rooms-editor');
          const field=input.getBoundingClientRect(), link=row.querySelector('a').getBoundingClientRect();
          const cue=row.querySelector('.room-placeholder'), cueBox=cue.getBoundingClientRect();
          const roomWidth=editor.clientWidth-parseFloat(getComputedStyle(editor).paddingLeft)-parseFloat(getComputedStyle(editor).paddingRight);
          const threshold=18*parseFloat(getComputedStyle(document.documentElement).fontSize);
          return {sideBySide:field.top<link.bottom&&link.top<field.bottom,wide:roomWidth>=threshold,fieldHeight:field.height,
            pitch:row.parentElement.nextElementSibling?.getBoundingClientRect().top-row.parentElement.getBoundingClientRect().top,
            roomFirst:field.top<link.top-.5 || field.left<link.left-.5,
            roomHint:cue.textContent,placeholder:input.placeholder,cueFits:cueBox.left>=field.left&&cueBox.right<=field.right&&cueBox.top>=field.top&&cueBox.bottom<=field.bottom};
        });
        assert.ok(roomLayout.fieldHeight>=44);
        assert.ok(roomLayout.roomFirst,'Room field comes before Teacher in the visible row');
        assert.equal(roomLayout.sideBySide,roomLayout.wide,'Rooms only use two columns when both controls fit');
        assert.ok(roomLayout.pitch<=(roomLayout.wide?58:scale===100?96:140),'Room rows must remain compact');
        assert.equal(roomLayout.roomHint,roomLayout.placeholder.replace(/ \(expected\)$/," expected"));
        assert.ok(roomLayout.cueFits,'The expected room must fit without clipping');
        const beforeRoom=await roomField.inputValue();
        await roomLink.press('Enter'); await focused(heading('Nell Wrenford'));
        await back(); await focused(roomLink);
        assert.equal(await roomField.inputValue(),beforeRoom);
        await roomField.click(); await focused(roomField);
        const cue=roomField.locator('..').locator('.room-placeholder');
        if(!beforeRoom)await cue.waitFor({state:'visible'});
        await shot('office-room-focused');
        await roomField.fill('Draft studio'); assert.equal(await roomField.inputValue(),'Draft studio');
        await cue.waitFor({state:'hidden'});
        await roomField.fill(beforeRoom); await roomField.press('Tab');
        if(!beforeRoom)await cue.waitFor({state:'visible'});
        await p.getByRole('button',{name:'Save',exact:true}).waitFor();
        await go('/explore/staff/registers');
        await p.locator('#fTeacher').selectOption('t-oak');
        const result = p.locator('.dash').getByRole('link',{name:'Idris Bellmere',exact:true});
        await arrowLink(result);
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
        const staffSearchButton = p.getByRole('button',{name:'Search',exact:true});
        await p.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));
        const registersY = await p.evaluate(()=>scrollY), registersUrl = p.url();
        const registersHistory = await p.evaluate(()=>window.navigation?.currentEntry.index);
        await staffSearchButton.evaluate(el=>el.click());
        const staffSearch=p.locator('#portal-search[open]'), staffInput=staffSearch.locator('#portal-query');
        await staffInput.fill('Idris Bellmere');
        const hit=staffSearch.getByRole('option',{name:'Idris Bellmere Teacher',exact:true});
        for(const browserBack of [false,true]) {
          await hit.click(); await focused(heading('Idris Bellmere'));
          if (browserBack) await p.goBack(); else await back();
          await focused(hit);
          if (!browserBack) await shot('office-search-return');
          assert.equal(await staffInput.inputValue(),'Idris Bellmere');
          assert.equal(p.url(),registersUrl);
          assert.equal(await p.evaluate(()=>scrollY),registersY);
          assert.equal(await p.locator('#fTeacher').inputValue(),'t-oak');
          assert.equal(await p.locator('#eTeacher').inputValue(),'t-maple');
          assert.equal(await p.evaluate(()=>window.navigation.currentEntry.index),registersHistory+1);
        }
        await p.goBack(); await focused(staffSearchButton);
        assert.equal(await p.evaluate(()=>window.navigation.currentEntry.index),registersHistory);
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
        await findProfile('Idris Bellmere','Teacher','bELLmere',true);
        await findProfile('Idris Bellmere','Teacher','  BeLmerE  ',true);
        await findProfile('Maren Whitlock','Teacher','Maren',width>=600);
        if (width>=600) {
          await go('/explore/staff/register');
          await p.waitForURL(/\/explore\/staff\/register\/\d{4}-\d{2}-\d{2}$/u);
        }
        const searchFrom = p.url();
        await p.evaluate(()=>window.profileTestDocument=true);
        const {dialog:teacherSearch,input:teacherQuery}=await openSearch();
        await teacherQuery.fill('Maren');
        await teacherSearch.getByRole('option',{name:'Maren Whitlock Teacher',exact:true}).click();
        const contactCta=p.getByRole('link',{name:'Contact details',exact:true});
        assert.ok(await contactCta.locator('.contact-details-icon svg').isVisible());
        await contactCta.click();
        await heading('Maren Whitlock').waitFor();
        assert.equal(new URL(p.url()).searchParams.get('from'),'teacher');
        const contactChrome=async()=>{
          for (const name of ['Menu','Search','Switch view']) assert.ok(await p.getByRole('button',{name,exact:true}).isVisible(), `${name} remains available in Contact details`);
        };
        await contactChrome();
        await p.getByRole('button',{name:'Message teacher',exact:true}).click();
        assert.equal(await p.locator('#teacher-contact-message').getByRole('link',{name:'Maren Whitlock',exact:true}).getAttribute('href'),'/explore/staff/teachers/t-alder');
        await contactChrome();
        assert.equal(await p.locator('#teacher-office-record,#teacher-office-contact,#teacher-office-parking,#teacher-office-pupils').count(),0);
        await fit(); await shot('teacher-search-contact-message');
        // A cached history return does not dispatch another load event.
        await p.evaluate(() => history.back());
        await heading('Maren Whitlock').waitFor();
        if (!warmHistory) assert.equal(await p.evaluate(()=>Boolean(window.profileTestDocument)),false,'Contact return must create a new document for the cold regression');
        await p.getByRole('region',{name:'Teaching and contact',exact:true}).getByText('Cello',{exact:true}).waitFor();
        await back();
        const restoredSearch=p.locator('#portal-search[open]');
        await focused(restoredSearch.getByRole('option',{name:'Maren Whitlock Teacher',exact:true}));
        assert.equal(await restoredSearch.locator('#portal-query').inputValue(),'Maren');
        assert.equal(p.url(),searchFrom);
        await shot('teacher-search-after-contact-back');
        await restoredSearch.getByRole('button',{name:'Close',exact:true}).click();
        await focused(p.getByRole('button',{name:'Search',exact:true}));
        // A direct/pasted profile must fall back inside the Portal, not to the previous document.
        await p.goto('about:blank');
        await go('/explore/staff/teachers/t-alder'); await heading('Maren Whitlock').waitFor();
        await back();
        await p.getByRole('button',{name:'Search',exact:true}).waitFor();
        assert.equal(p.url(),origin+'/explore/staff/');
        assert.equal(await p.locator('#portal-search[open]').count(),0);
        await go('/explore/staff/?role=teacher');
        await expectHiddenName(directoryPupilName);

        await go('/explore/staff/teachers/t-oak');
        await heading('Idris Bellmere').waitFor();
        assert.equal(await p.locator('#teacher-office-record,#teacher-office-contact,#teacher-office-parking,#teacher-office-pupils').count(),0);
        await go(otherPupilPath); await heading('Profile unavailable').waitFor();
        await go('/explore/staff/messages');
        const composer=p.getByRole('region',{name:'New message',exact:true});
        await p.getByRole('button',{name:'New message',exact:true}).click();
        await composer.locator('#tcSubj').fill('Included pupil return');
        await composer.locator('[data-act=tcto]').click();
        const group=composer.locator('.tc-groups [data-tcaud]').first();
        await group.check();
        const included=composer.locator('.tc-included details');
        await included.locator('summary').click();
        const includedPupil=included.locator('a[data-act=pupilopen]').first();
        const includedName=await includedPupil.innerText();
        await includedPupil.click(); await focused(heading(includedName));
        await back(); await focused(includedPupil);
        assert.notEqual(await included.getAttribute('open'),null);
        await fit(); await shot('teacher-picker-return');
        assert.ok(await group.isChecked());
        assert.equal(await composer.locator('#tcSubj').inputValue(),'Included pupil return');
        await findProfile(includedName,'Pupil',includedName);
        assert.equal(await composer.locator('#tcSubj').inputValue(),'Included pupil return');
        await go('/explore/staff/teachers/t-maple'); await heading('Nell Wrenford').waitFor();
        assert.equal(await p.getByRole('link',{name:'Message teacher',exact:true}).count(),0,'No self-message action');
        await go('/explore/staff/teacher-contacts/?from=teacher&teacher=t-maple#message');
        await heading('Nell Wrenford').waitFor();
        assert.equal(await p.locator('#teacher-contact-message').count(),0,'Direct composer intent cannot enable self-messaging');
        await go('/explore/staff/?role=office');
        await go('/explore/staff/teachers/t-maple'); await heading('Nell Wrenford').waitFor();
        assert.equal(await p.getByRole('link',{name:'Message teacher',exact:true}).count(),0,'Office profile does not inherit the Teacher action');
        await go('/explore/staff/teacher-contacts/?from=teacher&teacher=t-maple#message');
        await heading('Nell Wrenford').waitFor();
        assert.equal(await p.locator('#teacher-contact-message').count(),0,'Wrong active role cannot use the Teacher composer intent');
        await go('/explore/staff/?role=teacher');
        await p.getByRole('button',{name:'Switch view',exact:true}).click();
        await p.getByRole('menuitem',{name:'Switch view',exact:true}).click();
        await p.getByRole('menuitem',{name:/^Idris Bellmere/}).click();
        await p.waitForFunction(()=>JSON.parse(localStorage.getItem('cms-portal-guest-v1-session-staff')).userId==='t-oak');
        await go('/explore/staff/teacher-contacts/?from=teacher&teacher=t-missing#message');
        assert.equal(await p.locator('#teacher-contact-message').count(),0,'Missing contact cannot open a composer');
        await go('/explore/staff/');
        const nellSearch=await openSearch(); await nellSearch.input.fill('Nell');
        await nellSearch.dialog.getByRole('option',{name:'Nell Wrenford Teacher',exact:true}).click();
        await focused(heading('Nell Wrenford'));
        const messageTeacher=p.getByRole('link',{name:'Message teacher',exact:true});
        const teacherMessageIcon=await rightActionIcon(messageTeacher);
        const teacherContactIcon=await rightActionIcon(p.getByRole('link',{name:'Contact details',exact:true}));
        assert.notEqual(teacherMessageIcon,teacherContactIcon);
        await messageTeacher.scrollIntoViewIfNeeded();
        const action=await messageTeacher.boundingBox(); assert.ok(action.width>=44 && action.height>=44);
        assert.equal(await messageTeacher.evaluate(el=>getComputedStyle(el).textDecorationLine),'none');
        await fit(); await shot('nell-profile-message-action');
        if(width<600) await messageTeacher.tap(); else await messageTeacher.press('Enter');
        await p.getByRole('textbox',{name:'Subject',exact:true}).waitFor();
        assert.equal(await p.locator('#teacher-contact-message').getByRole('link',{name:'Nell Wrenford',exact:true}).getAttribute('href'),'/explore/staff/teachers/t-maple');
        assert.equal(await p.getByRole('textbox',{name:'Subject',exact:true}).inputValue(),'');
        assert.equal(new URL(p.url()).hash,'');
        await fit(); await shot('nell-direct-message-composer');
        const composerHeading=heading('Nell Wrenford');
        const subject=p.getByRole('textbox',{name:'Subject',exact:true});
        if(width<600){
          await focused(composerHeading);
          assert.equal(await composerHeading.evaluate(el=>getComputedStyle(el).outlineStyle),'none','Touch focus stays on a quiet heading');
          await p.keyboard.press('Tab');
          await focused(p.locator('.teacher-contact-party a').nth(0));
          await p.keyboard.press('Tab');
          await focused(p.locator('.teacher-contact-party a').nth(1));
          await p.keyboard.press('Tab');
        }
        await focused(subject);
        const partyLinks = p.locator('#teacher-contact-message .teacher-contact-party a');
        for (const party of await partyLinks.all()) {
          assert.ok(await party.evaluate(el => {
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            for (let node=walker.nextNode();node;node=walker.nextNode()) {
              for (const word of node.textContent.matchAll(/\S+/g)) {
                const span = document.createRange();
                span.setStart(node,word.index); span.setEnd(node,word.index+word[0].length);
                if (new Set(Array.from(span.getClientRects(),rect=>rect.top)).size !== 1) return false;
              }
            }
            return true;
          }), 'Full teacher name words fit in the direct-entry composer');
        }
        assert.notEqual(await subject.evaluate(el=>getComputedStyle(el).outlineStyle),'none','Focused subject keeps its outline');
        await p.keyboard.press('Tab');
        const body=p.getByRole('textbox',{name:'Message',exact:true});
        await focused(body);
        assert.notEqual(await body.evaluate(el=>getComputedStyle(el).outlineStyle),'none','Focused message keeps its outline');
        await shot('nell-composer-keyboard-focus');
        const composerUrl = p.url();
        await subject.fill('Direct entry draft'); await body.fill('Fictional unsent note');
        for (const [index,targetName,targetId] of [[0,'Nell Wrenford','t-maple'],[1,'Idris Bellmere','t-oak']]) {
          const link = partyLinks.nth(index);
          const cachedReturns = await p.evaluate(() => window.profileCachedReturns);
          if (width<600) await link.tap(); else await link.press('Enter');
          await heading(targetName).waitFor();
          assert.equal(new URL(p.url()).pathname,`/explore/staff/teachers/${targetId}`);
          await back();
          // A back/forward-cache restore commits the history traversal without a fresh load event.
          await p.waitForURL(composerUrl,{waitUntil:'commit'});
          if (warmHistory) await p.waitForFunction(n=>window.profileCachedReturns===n+1,cachedReturns);
          const resume = p.getByRole('button',{name:'Resume draft',exact:true});
          await p.locator('#teacher-contact-message, [data-contact-act=compose]').first().waitFor();
          if (await resume.isVisible()) { await focused(resume); await resume.click(); }
          else await focused(link);
          assert.equal(await subject.inputValue(),'Direct entry draft');
          assert.equal(await body.inputValue(),'Fictional unsent note');
          assert.deepEqual(await partyLinks.allTextContents(),['Nell Wrenford','Idris Bellmere']);
        }
        await p.evaluate(()=>history.back()); await heading('Nell Wrenford').waitFor();
        await back(); const nellRestored=p.locator('#portal-search[open]');
        await focused(nellRestored.getByRole('option',{name:'Nell Wrenford Teacher',exact:true}));
        assert.equal(await nellRestored.locator('#portal-query').inputValue(),'Nell');
        await go('/explore/parents/?role=parent');
        const parentLink = p.locator('h2.pagetitle a.person-link');
        await parentLink.waitFor(); const parentName = await parentLink.innerText();
        await parentLink.click(); await focused(heading(parentName)); await fit(); await shot('parent-profile');
        const child = p.locator('.family-profile [data-act="pupilopen"]').first();
        const childName = await child.innerText(); await child.click(); await focused(heading(childName));
        assert.equal(await p.locator('#teacher-office-contact,#teacher-office-record,.pp-note').count(),0);
        await shot('family-pupil'); await back(); await focused(child); await back(); await focused(parentLink);
        await findProfile(childName,'Pupil',childName,true);
        await expectHiddenName(directoryPupilName);
        await expectHiddenName('Maren Whitlock');
        await go('/explore/parents/teachers/t-alder'); await heading('Profile unavailable').waitFor();
        await go('/explore/parents/?role=parent');
        await expectHiddenName('Idris Bellmere');
        await expectHiddenName('Idris Belmere');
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
        assert.equal(await rightActionIcon(p.getByRole('button',{name:'Message teacher',exact:true})),teacherMessageIcon);
        assert.equal(await rightActionIcon(p.getByRole('link',{name:'Contact details',exact:true})),teacherContactIcon);
        await fit(); await shot('nell-parent-profile-actions');
        await back(); await focused(recipient);
        assert.equal(await p.locator('#pnTeacher').inputValue(),'t-maple');
        assert.equal(await p.locator('#pnBody').inputValue(),'This stays a draft.');
        await go('/explore/staff/carers/no-such-carer'); await heading('Profile unavailable').waitFor();
        await go('/explore/finance/');
        const row=p.locator('.pr-compact-row').filter({hasText:'EX-104'}).first();
        const disclosure=row.locator('summary');
        await row.waitFor();
        if(await disclosure.isVisible() && await row.locator('details').getAttribute('open')===null) await disclosure.click();
        const family=row.getByRole('link',{name:'Glenmere family',exact:true}).first();
        await arrowLink(family); await family.click();
        const financeDialog=p.locator('#role-profile-panel[open]');
        await focused(financeDialog.getByRole('heading',{name:'Glenmere family account'}));
        const pupilList=financeDialog.getByRole('region',{name:'Pupils',exact:true}).getByRole('list');
        assert.deepEqual(await pupilList.getByRole('listitem').allTextContents(),['Lyra','Otis']);
        const pup=await pupilList.getByRole('link').evaluateAll(links=>links.map(link=>{
          const r=link.getBoundingClientRect();return {width:r.width,height:r.height,top:r.top,icon:getComputedStyle(link,'::after').clipPath,justify:getComputedStyle(link).justifyContent,listWidth:link.closest('ul').getBoundingClientRect().width};
        }));
        assert.equal(pup.length,2);
        assert.ok(pup.every(({width,height,icon,justify})=>width>=44&&height>=44&&icon.startsWith('polygon(')&&justify==='space-between'),'Clearly separated pupil targets with a trailing arrow');
        if(width<600&&scale===100){
          assert.equal(new Set(pup.map(({top})=>Math.round(top))).size,2,'One pupil link per row on phones');
          assert.ok(pup.every(({width,listWidth})=>width>=listWidth-1),'Pupil links run the full width on phones');
        }
        const facts=await financeDialog.locator('.role-profile-facts > div').evaluateAll(rows=>rows.map(row=>{
          const [term,def]=row.children, a=term.getBoundingClientRect(), b=def.getBoundingClientRect();
          const amount=document.createRange(); amount.selectNodeContents(def);
          return [term.textContent.trim(),def.textContent.trim(),Math.abs(a.top-b.top)<4,a.right<=b.left||a.bottom<=b.top,getComputedStyle(def).textAlign,amount.getClientRects().length];
        }));
        assert.deepEqual(facts.map(f=>f.slice(0,2)),[['Invoices','EX-104'],['Total invoiced','£648.00'],['Paid to date','£432.00'],['Outstanding','£216.00'],['Credit balance','£0.00'],['Due now','£108.00']]);
        assert.ok(facts.every(([, ,sameLine,noOverlap,align,lines])=>(scale===200||sameLine)&&noOverlap&&align==='end'&&lines===1),'Amounts stay whole and right-aligned, even if an enlarged row needs to stack');
        assert.ok(await financeDialog.evaluate(el=>el.scrollWidth<=el.clientWidth),'No sideways Profile scrolling');
        await fit(); await shot('finance-glenmere-family');
        if(scale===200){await financeDialog.locator('.role-profile-facts > div').last().scrollIntoViewIfNeeded();await shot('finance-glenmere-enlarged-totals');}
        for(const name of ['Lyra','Otis']){
          const pupil=pupilList.getByRole('link',{name,exact:true});
          if(width<600) await pupil.tap(); else await pupil.press('Enter');
          await focused(financeDialog.getByRole('heading',{name,exact:true}));
          await fit(); if(name==='Lyra')await shot('finance-pupil');
          await financeDialog.getByRole('button',{name:'Back',exact:true}).click(); await focused(pupil);
        }
        await financeDialog.getByRole('button',{name:'Back',exact:true}).click(); await focused(family);
        assert.notEqual(await row.locator('details').getAttribute('open'),null);
        const globalSearch=p.getByRole('button',{name:'Search',exact:true});
        await globalSearch.click();
        const search=p.locator('#portal-search[open]'), input=search.locator('#portal-query');
        await input.fill('Lyra');
        const option=search.getByRole('option',{name:'Lyra student profile',exact:true});
        await option.click();
        await focused(financeDialog.getByRole('heading',{name:'Lyra',exact:true}));
        await financeDialog.getByRole('button',{name:'Back',exact:true}).click();
        await focused(option); assert.equal(await input.inputValue(),'Lyra');
        await shot('finance-search-return');
        await option.press('Enter');
        await focused(financeDialog.getByRole('heading',{name:'Lyra',exact:true}));
        await p.keyboard.press('Escape');
        await focused(option); assert.equal(await input.inputValue(),'Lyra');
        await search.getByRole('button',{name:'Close',exact:true}).click(); await focused(globalSearch);
        await go('/explore/finance/reminders/');
        await p.getByRole('button',{name:'Prepare reminder',exact:true}).click();
        const recipientChoice=p.locator('.pr-choice').filter({has:p.locator('input[name=pr-contact]')}).first();
        const toggle=recipientChoice.locator('label.pr-recipient-toggle');
        const checkbox=toggle.getByRole('checkbox');
        const profile=recipientChoice.getByRole('link');
        await toggle.scrollIntoViewIfNeeded();
        const hitBox=await toggle.boundingBox();
        assert.ok(hitBox.width>=44 && hitBox.height>=44,'Recipient selection target must be at least 44px square');
        const inputBox=await checkbox.boundingBox();
        assert.ok(inputBox.x>hitBox.x+2 && inputBox.y>hitBox.y+2,'Test activates the label outside the checkbox');
        const edge = {position:{x:2,y:2}};
        if(width < 600) await toggle.tap(edge); else await toggle.click(edge);
        assert.equal(await checkbox.isChecked(),true);
        await focused(checkbox);
        await p.keyboard.press('Space');
        // Space toggles the native checkbox on key-up. Wait for its state
        // and for the reminder handler to update the dependent action.
        await p.waitForFunction(el=>!el.checked && el===document.activeElement && document.querySelector('[data-reminder=simulate]').disabled,await checkbox.elementHandle());
        assert.equal(await checkbox.isChecked(),false);
        if(width < 600) await toggle.tap(edge); else await toggle.click(edge);
        assert.equal(await checkbox.isChecked(),true);
        const financeRecipientName=await profile.innerText();
        await fit(); await shot('finance-reminder-recipient');
        await profile.click();
        await focused(financeDialog.getByRole('heading',{name:financeRecipientName,exact:true}));
        await financeDialog.getByRole('button',{name:'Back',exact:true}).click(); await focused(profile);
        assert.equal(await checkbox.isChecked(),true,'Opening a recipient profile must not toggle selection');
        await go('/explore/admissions/');
        const card=p.locator('[data-card=ADM-101]');
        const applicant=card.getByRole('link',{name:'Merrin Marshlark',exact:true});
        await arrowLink(applicant);
        await arrowLink(card.locator('[data-open]'),'::before');
        await shot('admissions-board-links');
        await applicant.click();
        const admissionDialog=p.locator('#ad-person-profile[open]');
        await focused(admissionDialog.getByRole('heading',{name:'Merrin Marshlark',exact:true}));
        assert.equal(await admissionDialog.getByText('Finance profile',{exact:true}).count(),0);
        const parentOfApplicant=admissionDialog.locator('[data-ad-person-profile=parent]');
        await parentOfApplicant.click();
        await focused(admissionDialog.locator('h2')); await fit(); await shot('admissions-carer');
        await admissionDialog.getByRole('button',{name:'Back',exact:true}).click(); await focused(parentOfApplicant);
        await admissionDialog.getByRole('button',{name:'Back',exact:true}).click(); await focused(applicant);
        await card.locator('[data-open]').click(); await p.getByRole('heading',{name:'Application ADM-101',exact:true}).waitFor();
        // Add two isolated group lessons so the Rooms disclosure is exercised in every cohort.
        await go('/explore/staff/?role=office');
        await go(roomsTarget);
        const roomDate=await p.locator('#rDate').inputValue();
        await p.evaluate(date=>{
          const key='cms-portal-guest-v1';
          const fixture=JSON.parse(localStorage.getItem(key));
          for (let i=0;i<2;i++) fixture.slots.push({
            id:`rooms-width-${i}`,teacherId:'t-maple',date,time:`0${i+8}:00 - 0${i+8}:30`,
            title:'Kindergarten',kind:'group',pupilId:'p-rooms-width',group:`Kindergarten Group ${81+i}`,
          });
          localStorage.setItem(key,JSON.stringify(fixture));
        },roomDate);
        await p.reload();
        const groups=p.locator('.rooms-editor').getByRole('button',{name:'Groups',exact:true});
        await groups.waitFor();
        const measureGroups=async expected=>{
          assert.equal(await groups.getAttribute('aria-expanded'),expected);
          const box=await groups.boundingBox();
          assert.ok(box && box.width>=44 && box.height>=44,'Groups keeps a 44px minimum target');
          return box.width;
        };
        const collapsedWidth=await measureGroups('false');
        await groups.press('Enter');
        assert.ok(Math.abs((await measureGroups('true'))-collapsedWidth)<0.5,'Groups width stays stable when expanded');
        await fit(); await shot('office-rooms-groups-open');
        await groups.press('Enter');
        assert.ok(Math.abs((await measureGroups('false'))-collapsedWidth)<0.5,'Groups width returns unchanged when collapsed');
        assert.deepEqual(problems,[]);
        console.log(`PASS person profiles ${width}px ${theme} ${scale}%: exact names, history, focus, role boundaries and responsive columns`);
      } finally { await ctx.close(); }
    }
    const fallback=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:568},colorScheme:'dark'});
    try {
      if(!hosted) await fallback.route('**/*',async route=>{
        if(route.request().url()===origin+'/portal-link-fallback-check')return route.fulfill({status:404,path:path.join(root,'404.html'),contentType:'text/html'});
        return route.abort();
      });
      const page=await fallback.newPage();
      assert.equal((await page.goto(origin+'/portal-link-fallback-check')).status(),404);
      const home=page.getByRole('link',{name:'Go to Home',exact:true});
      await home.waitFor();await page.keyboard.press('Tab');
      const style=await home.evaluate(el=>[getComputedStyle(el).textDecorationLine,el===document.activeElement,getComputedStyle(el).outlineStyle]);
      assert.deepEqual(style,['none',true,'solid']);
      assert.equal(await home.getAttribute('href'),'/');
      assert.ok((await home.boundingBox()).height>=44);
      console.log('PASS no-script 404 Home CTA is visible and keyboard focusable');
    } finally { await fallback.close(); }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});
