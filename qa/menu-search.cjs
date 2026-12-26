const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const origin = 'https://colourstrings-portal-staging.pages.dev';
const root = path.resolve(process.env.PORTAL_CANDIDATE || 'deploy');
const shots = process.env.PORTAL_MENU_SEARCH_SHOTS;
const mime = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.json':'application/json','.png':'image/png','.ico':'image/x-icon','.webmanifest':'application/manifest+json'};
const routes = {
  teacher:'/explore/staff/?role=teacher', office:'/explore/staff/?role=office',
  parent:'/explore/parents/?role=parent', finance:'/explore/finance/',
  contact:'/explore/staff/teachers/t-alder', admissions:'/explore/admissions/',
};

(async () => {
  const browser = await chromium.launch();
  try {
    for (const [width,height] of [[320,568],[390,850],[1440,900]]) for (const theme of ['light','dark']) {
      const phone = width < 700;
      for (const [role,route] of Object.entries(routes)) {
        const context = await browser.newContext({viewport:{width,height},isMobile:phone,hasTouch:phone,colorScheme:theme,serviceWorkers:'block'});
        const forbidden = [], errors = [];
        await context.route('**/*', handler => {
          const req = handler.request(), url = new URL(req.url());
          if (url.origin !== origin || req.method() !== 'GET') { forbidden.push(req.method()); return handler.abort(); }
          const pathname = url.pathname;
          let asset = path.join(root,pathname,pathname.endsWith('/')?'index.html':'');
          if ((!fs.existsSync(asset) || !fs.statSync(asset).isFile()) && !path.extname(pathname) && /^\/explore\/(staff|parents)\//.test(pathname)) asset = path.join(root,pathname.split('/').slice(0,3).join('/'),'index.html');
          return asset.startsWith(root+path.sep) && fs.existsSync(asset)
            ? handler.fulfill({path:asset,contentType:mime[path.extname(asset)] || 'application/octet-stream'})
            : handler.fulfill({status:404});
        });
        const page = await context.newPage(); page.setDefaultTimeout(6500); page.on('pageerror',error=>errors.push(error.message));
        try {
          assert.equal((await page.goto(origin+'/explore/')).status(),200);
          const entryRole = role === 'contact' ? 'Teacher' : role[0].toUpperCase()+role.slice(1);
          await page.getByRole('link',{name:entryRole,exact:true}).click();
          if (role === 'contact') {
            await page.locator('.hd-avatar').waitFor();
            assert.equal((await page.goto(origin+route)).status(),200);
          }
          const menuButton = page.locator('.portal-shared-head [data-shared-menu]');
          const headerSearch = page.locator('.portal-shared-head [data-act=search]');
          const menu = page.locator('#portal-menu');
          const search = page.locator('#portal-search');
          const input = search.locator('#portal-query');
          await menuButton.click();
          const inMenu = menu.getByRole('button',{name:'Search',exact:true});
          if (role === 'admissions') {
            assert.equal(await inMenu.count(),0,'The new control does not introduce search to Admissions');
            assert.equal(await headerSearch.count(),0);
            continue;
          }
          assert.equal(await inMenu.textContent(),'');
          const [box, close, heading] = await Promise.all([inMenu.boundingBox(),menu.getByRole('button',{name:'Close',exact:true}).boundingBox(),menu.locator('h2').boundingBox()]);
          assert.ok(box.width>=44 && box.height>=44 && heading.x+heading.width<=box.x && box.x+box.width<=close.x);
          assert.equal(await menu.evaluate(node=>node.scrollTop),0);
          assert.ok(await menu.evaluate(node=>node.clientWidth+1>=node.scrollWidth));
          if (shots && role==='teacher') {
            fs.mkdirSync(shots,{recursive:true});
            await page.evaluate(()=>document.fonts.ready);
            await page.screenshot({path:path.join(shots,`menu-${width}-${theme}.png`)});
          }
          const address = page.url();
          if (phone) await inMenu.click(); else await inMenu.press('Enter');
          await search.waitFor(); await menu.waitFor({state:'hidden'});
          assert.equal(page.url(),address);
          assert.ok(await input.evaluate(node=>document.activeElement===node));
          assert.ok(await search.evaluate(node=>node.matches(':modal')));
          const bounds = await search.boundingBox();
          if (phone) assert.equal(Math.round(bounds.width),width);
          else assert.ok(bounds.width<width && Math.abs(2*bounds.x+bounds.width-width)<3);
          if (shots && role==='teacher') await page.screenshot({path:path.join(shots,`search-${width}-${theme}.png`)});
          await input.fill('zzq-no-match');
          await search.getByText('No results',{exact:true}).waitFor();
          if (theme === 'dark') await page.goBack();
          else await search.getByRole('button',{name:'Close',exact:true}).click();
          await search.waitFor({state:'hidden'});
          assert.equal(page.url(),address);
          assert.equal(await page.evaluate(()=>history.state?.__colourstringsNavigationPanel),undefined);
          assert.equal(await menu.isVisible(),false);
          await page.waitForFunction(node=>document.activeElement===node,await headerSearch.elementHandle());
          assert.deepEqual(errors,[]);
          assert.deepEqual(forbidden,[]);
        } catch (error) {
          throw new Error(`${role} ${width}px ${theme} at ${page.url()}: ${await page.title()}, ${await page.locator("body").innerText()}, ${errors.join("; ")}`,{cause:error});
        } finally { await context.close(); }
      }
      console.log(`PASS ${width}px ${theme}: Teacher, Office, Parent, Finance, contact and Admissions Menu Search`);
    }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
