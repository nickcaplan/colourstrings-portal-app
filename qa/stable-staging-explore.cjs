const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const canonical = process.env.PORTAL_SMOKE_ORIGIN || 'https://staging.colourstrings-portal.pages.dev';
assert.ok(['https://staging.colourstrings-portal.pages.dev','https://colourstrings-portal.pages.dev','https://colourstrings-portal-staging.pages.dev'].includes(canonical), 'Unrecognised release origin');
const fixedPath = '/explore/';
const mode = process.argv[2];
if (!['--candidate', '--hosted'].includes(mode)) throw new Error('Use --candidate <deploy directory> or --hosted.');
const candidate = mode === '--candidate' ? path.resolve(process.argv[3] || 'deploy') : null;
const rules = candidate ? fs.readFileSync(path.join(candidate,'_redirects'),'utf8').split('\n')
  .map(line=>line.trim()).filter(line=>line&&!line.startsWith('#')).map(line=>line.split(/\s+/)) : [];
const mime = { '.html':'text/html','.js':'application/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png' };
function localAsset(route) {
  const rule=rules.find(([from])=>from.endsWith('*') ? route.startsWith(from.slice(0,-1)) : from===route);
  if(rule && rule[2] !== '200') throw new Error(`Candidate redirect would move ${route} to ${rule[1]} (${rule[2]}).`);
  if(rule) route=rule[1];
  const file = path.resolve(candidate, `.${route.endsWith('/') ? route + 'index.html' : route}`);
  if (!file.startsWith(candidate + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return {status:404,contentType:'text/html',body:'Not found'};
  return {status:200,contentType:mime[path.extname(file)] || 'application/octet-stream',body:fs.readFileSync(file)};
}
(async () => {
  const b = await chromium.launch();
  try {
    const cases = [[320,'dark',1], [320,'light',1], [360,'light',1], [390,'dark',1], [390,'light',1], [320,'dark',2], [320,'light',2], [1440,'light',1], [1440,'dark',1]];
    for (const [width,colorScheme,scale] of cases) {
      const mobile=width<600;
      const c = await b.newContext({viewport:{width,height:850},isMobile:mobile,hasTouch:mobile,colorScheme,serviceWorkers:'block'});
      const requests=[];
      await c.route('**/*', r => {
        const q=r.request(),u=new URL(q.url());
        if(u.origin!==canonical || !['GET','HEAD'].includes(q.method())) { requests.push(`${q.method()} ${u.origin}`); return r.abort(); }
        if (!candidate) return r.continue();
        try { return r.fulfill(localAsset(u.pathname)); }
        catch (e) { requests.push(e.message); return r.abort(); }
      });
      const p=await c.newPage(), errors=[];
      p.setDefaultTimeout(9000);
      p.on('pageerror', e=>errors.push(e.message));
      const financeExpected = candidate ? fs.existsSync(path.join(candidate, 'explore/finance/index.html')) : process.env.PORTAL_EXPECT_FINANCE === '1';
      const roleList = financeExpected ? ['Teacher','Office','Finance','Parent'] : ['Teacher','Office','Parent'];
      const admissionsExpected = canonical === 'https://colourstrings-portal-staging.pages.dev' && (candidate ? fs.existsSync(path.join(candidate, 'explore/admissions/index.html')) : process.env.PORTAL_EXPECT_ADMISSIONS === '1');
      if (admissionsExpected) roleList.push('Admissions');
      for (const role of roleList) {
        const result=await p.goto(canonical+fixedPath,{waitUntil:'domcontentloaded'});
        console.log(`${mode} ${width}px requested=${canonical+fixedPath} resolved=${p.url()} status=${result.status()}`);
        assert.equal(result.request().redirectedFrom(),null,'The emailed address must not redirect');
        assert.equal(result.status(),200,'The exact emailed address must return 200');
        assert.equal(p.url(),canonical+fixedPath,'The exact emailed address must remain the chooser');
        const title=p.getByRole('heading',{name:'Explore Colourstrings',exact:true});
        await title.waitFor();
        assert.ok(await p.getByText('Choose a role to get started.',{exact:true}).isVisible());
        assert.equal(await p.locator('[data-shared-menu], #portal-menu').count(),0,'The chooser has no menu or hidden menu panel');
        const home=p.getByRole('link',{name:'Colourstrings Music School, Home',exact:true});
        assert.equal(await home.getAttribute('href'),fixedPath);
        assert.equal(await home.getAttribute('aria-current'),'page');
        assert.ok(await home.isVisible());
        const themeButton=p.getByRole('button',{name:colorScheme==='dark'?'Switch to light mode':'Switch to dark mode',exact:true});
        assert.ok(await themeButton.isVisible());
        const roles=p.getByRole('navigation',{name:'Choose a role'});
        const links=roles.getByRole('link');
        const guide=p.getByRole('link',{name:'User guide',exact:true});
        assert.equal(await guide.getAttribute('href'),'/guide/');
        assert.equal(await guide.getAttribute('target'),null);
        assert.equal(await guide.getAttribute('aria-describedby'),'explore-guide-detail');
        assert.equal(await guide.locator('#explore-guide-detail').innerText(),'How to use the Portal');
        assert.equal(await roles.getByRole('link',{name:'User guide',exact:true}).count(),0);
        assert.equal(await links.count(),roleList.length);
        for (const [index,name] of roleList.entries()) {
          const item=roles.getByRole('link',{name,exact:true});
          assert.equal(await item.count(),1);
          assert.equal(await links.nth(index).getAttribute('aria-labelledby'),await item.getAttribute('aria-labelledby'));
          const href=name==='Admissions'?'/explore/admissions/':`/explore/${name==='Parent'?'parents':name==='Finance'?'finance':'staff'}/?role=${name.toLowerCase()}`;
          assert.equal(await item.getAttribute('href'),href);
        }
        if(scale!==1) await p.evaluate(multiplier=>{
          const root=document.documentElement;
          root.style.fontSize=`${parseFloat(getComputedStyle(root).fontSize)*multiplier}px`;
        },scale);
        await p.evaluate(()=>document.fonts.ready);
        const titleFits=await title.evaluate(el=>el.scrollWidth<=el.clientWidth);
        assert.ok(titleFits,`Title overflows at ${width}px and ${scale}x text`);
        const layout=await links.evaluateAll(links=>links.map(link=>{
          const label=document.getElementById(link.getAttribute('aria-labelledby'));
          const detail=document.getElementById(link.getAttribute('aria-describedby'));
          const [icon, ,arrow]=link.children;
          const rect=link.getBoundingClientRect(), left=icon.getBoundingClientRect().right, right=arrow.getBoundingClientRect().left;
          const textRects=element=>{
            const range=document.createRange();
            range.selectNodeContents(element);
            return [...range.getClientRects()];
          };
          const labelRects=textRects(label), detailRects=textRects(detail);
          return {name:label.textContent,height:rect.height,lines:labelRects.length,hasDescription:detail.textContent.trim().length>0,
            contained:[...labelRects,...detailRects].every(r=>r.left>=left&&r.right<=right&&r.top>=rect.top&&r.bottom<=rect.bottom),
            bounds:[left,right],labelRects:labelRects.map(r=>[r.left,r.right]),detailRects:detailRects.map(r=>[r.left,r.right]),onScreen:rect.left>=0&&rect.right<=innerWidth};
        }));
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Horizontal overflow at ${width}px and ${scale}x text`);
        if(width===320&&scale===1){
          const heights=layout.map(item=>item.height);
          assert.ok(Math.max(...heights)-Math.min(...heights)<1,`Explore choices should have equal heights at 320px and standard text: ${heights.join(', ')}`);
        }
        for(const item of layout) assert.ok(item.height>=44&&item.lines===1&&item.hasDescription&&item.contained&&item.onScreen,`${width}px ${colorScheme} ${scale}x text: ${JSON.stringify(item)}`);
        assert.equal(await p.locator('input[type=password], .hd-avatar').count(),0);
        if (role !== 'Admissions') assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(key=>key.includes('session')).length),role==='Teacher'?0:1);
        const guideBox=await guide.boundingBox(), firstBox=await links.first().boundingBox(), lastBox=await links.last().boundingBox();
        const arrow=guide.locator('.explore-guide-arrow');
        assert.equal(await arrow.getAttribute('aria-hidden'),'true');
        assert.equal(await arrow.locator('path').getAttribute('d'),await links.first().locator('.explore-role-arrow path').getAttribute('d'),'Internal Guide navigation uses the same forward arrow as the roles');
        const bookSlot=await guide.locator('.explore-guide-symbol').boundingBox();
        const bookBox=await guide.locator('.explore-guide-symbol svg').boundingBox();
        const roleIconBox=await links.first().locator('.explore-role-symbol svg').boundingBox();
        const centerX=rect=>rect.x+rect.width/2;
        assert.ok(bookSlot&&bookBox&&roleIconBox&&Math.abs(centerX(bookBox)-centerX(bookSlot))<1&&Math.abs(centerX(bookBox)-centerX(roleIconBox))<1,'The Guide book is centred in its slot and has the same centreline as the role icons');
        const lastRoleArrow=await links.last().locator('.explore-role-arrow').boundingBox();
        const arrowBox=await arrow.boundingBox(), labelBox=await guide.locator('.explore-guide-label').boundingBox();
        assert.ok(arrowBox&&labelBox&&lastRoleArrow&&arrowBox.x>=labelBox.x+labelBox.width&&Math.abs(arrowBox.y+arrowBox.height/2-labelBox.y-labelBox.height/2)<1&&Math.abs(arrowBox.x-lastRoleArrow.x)<1,'The forward arrow stays on the label row and aligns with the role arrows');
        assert.equal(await guide.evaluate(node=>getComputedStyle(node).textDecorationLine),'none','Guide uses an arrow, not an underline');
        assert.ok(guideBox&&guideBox.height>=44&&Math.abs(guideBox.x-firstBox.x)<1&&Math.abs(guideBox.width-firstBox.width)<1,'Guide is a full-width 44px target aligned with the role list');
        const typeStyle=n=>{const c=getComputedStyle(n);return [c.fontSize,c.fontWeight,c.lineHeight,c.color];};
        assert.deepEqual(await guide.locator('#explore-guide-title').evaluate(typeStyle),await links.first().locator('strong').evaluate(typeStyle),'Guide title matches role title styling');
        assert.deepEqual(await guide.locator('#explore-guide-detail').evaluate(typeStyle),await links.first().locator('.explore-role-text span').evaluate(typeStyle),'Guide subheading matches role descriptions');
        const guideMin=await guide.evaluate(n=>getComputedStyle(n).minHeight);
        const roleMin=await links.first().evaluate(n=>getComputedStyle(n).minHeight);
        assert.equal(guideMin,roleMin,'Guide and roles use the same minimum card height');
        if(scale===1){
          const heights=layout.map(item=>item.height);
          assert.ok(Math.max(...heights)-Math.min(...heights)<1,'The standard-height roles remain equal to each other');
          if(width>=900&&!admissionsExpected){
            // With fewer rows the generic desktop fixture stretches its role grid
            // to the hero. The Guide occupies its own row below that grid.
            assert.ok(Math.abs(guideBox.height-parseFloat(roleMin))<1,'The separate Guide keeps its standard height if the generic desktop role grid stretches');
          }else{
            assert.ok(Math.abs(guideBox.height-lastBox.height)<1,'The Guide box matches the standard role height on phones and the five-role Staging desktop');
          }
        }
        const guideGap=guideBox.y-lastBox.y-lastBox.height;
        assert.ok(guideGap>=10&&guideGap<=16,'A small gap separates the Guide box from the last role');
        assert.notEqual(await guide.evaluate(n=>getComputedStyle(n).backgroundColor),await links.last().evaluate(n=>getComputedStyle(n).backgroundColor),'Guide styling is distinct from the role cards');
        if(width>=900){
          const hero=await p.locator('.explore-overview').boundingBox();
          assert.ok(Math.abs(hero.y+hero.height-lastBox.y-lastBox.height)<1,'Desktop hero aligns to the role list, not the Guide link');
        }
        if(role==='Teacher'){
          await links.last().focus();
          await p.keyboard.press('Tab');
          assert.ok(await guide.evaluate(node=>node===document.activeElement&&node.matches(':focus-visible')),'Guide follows the roles in keyboard order');
          await themeButton.click();
          assert.equal(await p.locator('html').getAttribute('data-theme'),colorScheme==='dark'?'light':'dark');
          await p.getByRole('button',{name:colorScheme==='dark'?'Switch to dark mode':'Switch to light mode',exact:true}).click();
          assert.equal(await p.locator('html').getAttribute('data-theme'),colorScheme);
          await p.evaluate(()=>scrollTo(0,0));
        }
        if (role==='Teacher' && process.env.PORTAL_EXPLORE_PROOF) {
          fs.mkdirSync(process.env.PORTAL_EXPLORE_PROOF,{recursive:true});
          await p.screenshot({path:path.join(process.env.PORTAL_EXPLORE_PROOF,`staging-explore-${width}-${colorScheme}-${scale}x.png`)});
        }
        const entry=roles.getByRole('link',{name:role,exact:true});
        if(!mobile){
          await entry.focus();
          assert.equal(await entry.evaluate(el=>el===document.activeElement),true);
          await p.keyboard.press('Enter');
        }else await entry.click();
        if (role === 'Finance') {
          if (!candidate) {
            const response = await p.request.get(canonical + '/explore/finance/', { maxRedirects: 0 });
            assert.equal(response.status(),200,'Hosted Finance requires its own physical index');
          }
          await p.getByRole('heading',{name:'Finance',exact:true}).waitFor();
        }
        else if (role === 'Admissions') await p.getByRole('heading',{name:'Admissions',exact:true}).waitFor();
        else await p.locator('.hd-avatar').waitFor();
        assert.equal(await p.locator('input[type=password]').count(),0);
        assert.equal(new URL(p.url()).origin,canonical);
        assert.ok(new URL(p.url()).pathname.startsWith(`/explore/${role==='Parent'?'parents':role==='Finance'?'finance':role==='Admissions'?'admissions':'staff'}/`));
      }
      assert.deepEqual(errors,[]);
      assert.deepEqual(requests,[]);
      await c.close();
    }
    console.log(`PASS ${mode}: exact ${canonical}${fixedPath} serves the chooser and all expected roles signed out at 320/360/390/1440px, including 200% text`);
  } finally { await b.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
