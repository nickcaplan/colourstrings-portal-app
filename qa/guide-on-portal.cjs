const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const hosted=process.argv.includes('--hosted');
const origin='https://colourstrings-portal-staging.pages.dev';
const publicPortal='https://colourstrings-portal.pages.dev';
const immutable=['https://1a2b3c4d.colourstrings-portal.pages.dev','https://1a2b3c4d.colourstrings-portal-staging.pages.dev'];
const portalPaths=new Set(['/explore/','/explore/admissions/guide/']);
const root=path.resolve(process.env.PORTAL_CANDIDATE||'deploy');
const out=process.env.PORTAL_GUIDE_SHOTS;
const mime={'.ico':'image/x-icon','.html':'text/html','.css':'text/css','.js':'application/javascript','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.json':'application/json'};
const sections=hosted?null:fs.readFileSync(path.join(root,'_headers'),'utf8').split('\n');
const csp=sections?.slice(sections.indexOf('/guide/*')+1).find(line=>line.trimStart().startsWith('Content-Security-Policy:'))?.split(': ').slice(1).join(': ');
assert.ok(hosted||csp, 'Exercise the Guide with the release CSP');
(async()=>{
  const browser=await chromium.launch();
  try {
    for(const [width,height,theme,scale] of [[320,568,'light',2],[390,744,'dark',1],[1440,900,'light',1]]){
      const ctx=await browser.newContext({viewport:{width,height},colorScheme:theme,hasTouch:width<700,serviceWorkers:'block'});
      const blocked=[],errors=[];
      await ctx.route('**/*',r=>{
        const req=r.request(),u=new URL(req.url());
        if (req.method()==='GET'&&u.origin===publicPortal&&portalPaths.has(u.pathname)&&req.isNavigationRequest()&&!u.search) {
          if(hosted)return r.continue();
          // Playwright only routes the first request in a 302 chain. Use an
          // offline document navigation so the second hop is routed as well.
          return r.fulfill({status:200,contentType:'text/html',
            body:`<!doctype html><meta http-equiv="refresh" content="0; url=${origin}${u.pathname}">`});
        }
        const immutableGuide=!hosted&&immutable.includes(u.origin)&&(u.pathname.startsWith('/guide/')||u.pathname==='/favicon.ico');
        if((u.origin!==origin&&!immutableGuide)||req.method()!=='GET'){blocked.push(`${req.method()} ${u.origin}${u.pathname}`);return r.abort();}
        if(hosted)return r.continue();
        let name=u.pathname;
        if(name.endsWith('/'))name+='index.html';
        else if(/^\/guide\/[a-z0-9-]+$/.test(name))name+='.html';
        let file=path.resolve(root,`.${name}`);
        if (/^\/explore\/finance\/[a-z]+\/?$/.test(u.pathname)) file=path.join(root,'explore/finance/index.html');
        if (/^\/explore\/(staff|parents)\/.+/.test(u.pathname) && !path.extname(u.pathname) && (!fs.existsSync(file)||!fs.statSync(file).isFile())) {
          file=path.join(root,'explore',u.pathname.split('/')[2],'index.html');
        }
        if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404});
        return r.fulfill({status:200,body:fs.readFileSync(file),contentType:mime[path.extname(file)]||'application/octet-stream',headers:{'X-Portal-Offline-Fixture':'yes',...(u.pathname.startsWith('/guide/')?{'Content-Security-Policy':csp}:{})}});
      });
      const p=await ctx.newPage();p.setDefaultTimeout(5000);p.on('pageerror',e=>errors.push(e.message));
      p.on('console',m=>{if(m.type()==='error'&&m.text().includes('Content Security Policy'))errors.push(m.text());});
      const landing=await p.goto(origin+'/guide/');assert.equal(landing.status(),200);
      assert.equal(await p.locator('html').getAttribute('data-theme'),theme);
      await p.getByRole('heading',{name:'Welcome to the Portal guide'}).waitFor();
      assert.equal(await p.locator('link[rel="icon"]').getAttribute('href'),'/favicon.ico');
      const icons=await Promise.all(['/favicon.ico','/explore/staff/favicon.ico','/explore/parents/favicon.ico'].map(async url=>{
        if(!hosted)return fs.readFileSync(path.join(root,`.${url}`));
        const res=await ctx.request.get(origin+url,{maxRedirects:0});
        assert.equal(res.status(),200,url);
        return res.body();
      }));
      assert.deepEqual([...icons[0].slice(0,4)],[0,0,1,0]);
      assert.deepEqual(icons[0],icons[1]);assert.deepEqual(icons[0],icons[2]);
      const returnToPortal=async(link,route,heading)=>{
        assert.equal(await link.count(),1);
        assert.equal(await link.getAttribute('href'),publicPortal+route);
        const canonical=p.waitForRequest(req=>req.isNavigationRequest()&&req.url()===publicPortal+route);
        const landed=p.waitForResponse(res=>res.url()===origin+route&&res.request().isNavigationRequest());
        await link.click(); await canonical; await p.waitForURL(origin+route);
        const target=await landed;
        assert.equal(target.status(),200);
        if(!hosted)assert.equal(target.headers()['x-portal-offline-fixture'],'yes',
          'The final navigation must serve the exact local candidate, never live Staging');
        await p.getByRole('heading',{name:heading,exact:true}).waitFor();
        assert.equal(await p.getByText(/This view is unavailable/).count(),0);
      };
      await returnToPortal(p.locator('footer a'),'/explore/','Explore Colourstrings');
      assert.equal(await p.locator('link[rel="icon"][sizes="any"]').getAttribute('href'),'/explore/staff/favicon.ico');
      const chooserGuide=p.getByRole('link',{name:'User guide',exact:true});
      const guideNavigation=p.waitForResponse(res=>res.url()===origin+'/guide/'&&res.request().isNavigationRequest());
      await chooserGuide.click();
      assert.equal((await guideNavigation).status(),200);
      // The navigation response can arrive before the Guide module binds the Menu button.
      await p.waitForLoadState('domcontentloaded');
      await p.getByRole('heading',{name:'Welcome to the Portal guide'}).waitFor();
      assert.equal(ctx.pages().length,1,'The chooser Guide link stays in the same tab');
      assert.ok(await p.getByRole('button',{name:'Menu',exact:true}).isVisible(),'The Guide retains its own menu');
      const guideMenu=p.getByRole('dialog',{name:'Menu',exact:true});
      await p.getByRole('button',{name:'Menu',exact:true}).click();
      await guideMenu.waitFor({state:'visible'});
      assert.deepEqual(await guideMenu.getByRole('heading',{level:3}).allTextContents(),['Start here','For teachers','For the office','For parents']);
      assert.equal(await guideMenu.locator('nav a[aria-current=page]').textContent(),'Welcome');
      if (width<700) assert.ok(await guideMenu.evaluate(el=>el.classList.contains('menu-document')&&el.scrollTop===0));
      assert.equal(await guideMenu.getByRole('link',{name:'Try a sample staff invoice',exact:true}).getAttribute('href'),'teacher-invoices.html');
      await guideMenu.getByRole('link',{name:'View invoices',exact:true}).click();
      await p.waitForURL(/\/guide\/parent-invoices(?:\.html)?$/);
      await p.goBack(); await p.getByRole('heading',{name:'Welcome to the Portal guide'}).waitFor();
      assert.equal(await guideMenu.isVisible(),false,'Back returns to the Guide without reopening its menu');
      await p.goBack();
      await p.getByRole('heading',{name:'Explore Colourstrings'}).waitFor();
      assert.equal(p.url(),origin+'/explore/');
      assert.ok(await chooserGuide.isVisible());
      const teacher=p.getByRole('link',{name:'Teacher',exact:true});await teacher.click();
      await p.getByRole('button',{name:'Menu',exact:true}).waitFor();
      await p.locator('.hd-avatar').click();const item=p.getByRole('menuitem',{name:/User guide/});
      await item.waitFor();
      if(out&&width===390){fs.mkdirSync(out,{recursive:true});await p.screenshot({path:path.join(out,'portal-user-guide-menu-390.png')});}
      assert.equal(await item.getAttribute('href'),'/guide/teacher-register');
      const receiver=ctx.waitForEvent('page');await item.click();const guide=await receiver;
      await guide.waitForURL(origin+'/guide/teacher-register');await guide.getByRole('heading',{name:'Take a register',exact:true}).waitFor();
      await guide.close();
      const portalMenu=p.locator('#portal-menu');
      const openMenu=()=>p.getByRole('button',{name:'Menu',exact:true}).click();
      const help=portalMenu.getByRole('link',{name:'User guide',exact:true});
      const dismissMenu=()=>portalMenu.getByRole('button',{name:'Close',exact:true}).click();
      await p.goto(origin+'/explore/finance/');
      await p.locator('#pr-ar-heading').waitFor();
      await openMenu();
      assert.equal(await help.getAttribute('href'),'/guide/office-finance#family-balances');
      if(out&&width===390) await p.screenshot({path:path.join(out,'context-finance-menu-390.png')});
      await help.click();
      await p.waitForURL(origin+'/guide/office-finance#family-balances');
      await p.locator('#family-balances').waitFor();
      if(out&&width===390) await p.screenshot({path:path.join(out,'context-finance-balances-390.png')});
      await p.goBack();
      await p.locator('#pr-ar-heading').waitFor();
      assert.equal(await portalMenu.isVisible(),false,'Back returns to Finance without opening Menu');
      await openMenu();
      await portalMenu.getByRole('button',{name:'Search',exact:true}).click();
      const search=p.locator('#portal-search');
      await search.locator('#portal-query').fill('Payment reminders');
      await search.getByRole('option',{name:'Payment reminders',exact:true}).click();
      await p.locator('#pr-reminder').waitFor();
      assert.equal(new URL(p.url()).pathname,'/explore/finance/reminders/');
      await openMenu();
      assert.equal(await help.getAttribute('href'),'/guide/office-finance#payment-reminders');
      await help.click();
      await p.waitForURL(origin+'/guide/office-finance#payment-reminders');
      await p.locator('#payment-reminders').waitFor();
      if(out&&width===1440) await p.screenshot({path:path.join(out,'context-finance-reminders-1440.png')});
      await p.goBack(); await p.locator('#pr-reminder').waitFor();
      await p.goBack(); await p.locator('#pr-ar-heading').waitFor();
      await openMenu();
      assert.equal(await help.getAttribute('href'),'/guide/office-finance#family-balances');
      await dismissMenu();
      if(width===390) {
        const cases=[
          ['/explore/staff/?role=office','/guide/office-dashboard'],
          ['/explore/staff/people','/guide/office-people'],
          ['/explore/staff/?role=teacher','/guide/teacher-register'],
          ['/explore/staff/timetable','/guide/teacher-timetable'],
          ['/explore/parents/','/guide/parent-home'],
          ['/explore/parents/timetable','/guide/parent-timetable'],
          ['/explore/finance/staff/','/guide/office-finance#staff-invoices'],
          ['/explore/finance/exceptions/','/guide/office-finance#payment-exceptions'],
          ['/explore/finance/deposits/','/guide/office-finance#deposits'],
          ['/explore/finance/extras/','/guide/office-finance#extras-invoices'],
          ['/explore/finance/bursary/','/guide/office-finance#bursary-report'],
          ['/explore/staff/teacher-contacts/?from=teacher','/guide/getting-started#find-a-teacher'],
          ['/explore/admissions/','/explore/admissions/guide/'],
        ];
        for(const [route,href] of cases) {
          assert.equal((await p.goto(origin+route)).status(),200,route);
          await openMenu();
          assert.equal(await help.getAttribute('href'),href,route);
          await dismissMenu();
        }
      }
      await p.goto(origin+'/guide/office-finance#family-balances');
      assert.equal(await p.locator('link[rel="icon"]').getAttribute('href'),'/favicon.ico');
      const anchor=p.locator('#family-balances');await anchor.waitFor();assert.equal(new URL(p.url()).hash,'#family-balances');
      if(scale===2)await p.addStyleTag({content:'html{font-size:200%!important}'});
      const shot=p.locator('img[src*="finance-controls--"]:visible');assert.equal(await shot.count(),1);
      await shot.evaluate(i=>i.decode());
      assert.match(await shot.getAttribute('src'),new RegExp(`${width<700?'mobile':'desktop'}-${theme}`));
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
      if(out){
        fs.mkdirSync(out,{recursive:true});
        await anchor.evaluate(el=>window.scrollBy(0,el.getBoundingClientRect().top-110));
        await p.screenshot({path:path.join(out,`finance-${width}-${theme}-${scale}x.png`)});
      }
      await p.getByRole('button',{name:'Menu',exact:true}).click();
      await p.getByRole('button',{name:theme==='light'?'Switch to dark mode':'Switch to light mode'}).click();
      assert.equal(await p.locator('html').getAttribute('data-theme'),theme==='light'?'dark':'light');
      await p.reload();assert.equal(await p.locator('html').getAttribute('data-theme'),theme==='light'?'dark':'light');
      if(width===390){
        for (const guideOrigin of hosted?[origin]:[origin,...immutable]) {
          await p.goto(guideOrigin+'/guide/teacher-register');
          await returnToPortal(p.getByRole('link',{name:'explore page',exact:true}),'/explore/','Explore Colourstrings');
          await p.goto(guideOrigin+'/guide/');
          await returnToPortal(p.getByRole('link',{name:'explore the portal without signing in',exact:true}),'/explore/','Explore Colourstrings');
          await p.goto(guideOrigin+'/guide/getting-started');
          await p.getByText('Choose Switch view to change roles. All choices are on one page; on a short screen, scroll the page to see the rest.',{exact:true}).waitFor();
          assert.equal(await p.getByText(/example controls/i).count(),0);
          await returnToPortal(p.getByRole('link',{name:'Admissions guide',exact:true}),'/explore/admissions/guide/','Admissions guide');
        }
      }
      assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
      console.log(`PASS Guide, canonical Portal return, menus, deep link, theme and screenshots at ${width}px / ${scale*100}%`);
      await ctx.close();
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
