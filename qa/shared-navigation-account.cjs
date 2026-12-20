const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(process.env.PORTAL_CANDIDATE || 'deploy');
const shots = process.env.SHARED_NAV_SHOTS;
const origin = 'https://portal-fixture.test';
const mime = {'.html':'text/html','.css':'text/css','.js':'application/javascript','.svg':'image/svg+xml','.jpg':'image/jpeg'};

(async () => {
  const browser = await chromium.launch();
  try {
    for (const [width, height, role, address, theme, scale] of [
      [320,568,'Teacher','teacher-fixture@example.test','light',100],
      [390,744,'Parent','parent@example.co.uk','dark',200],
      [1280,800,'Office','office@example.co.uk','light',100],
      [1440,900,'Teacher','teacher-fixture@example.test','dark',200],
    ]) {
      const context = await browser.newContext({viewport:{width,height},hasTouch:width<700,colorScheme:theme,serviceWorkers:'block'});
      const errors = [], blocked = [];
      const base = role === 'Parent' ? '/parents/' : '/staff/';
      await context.route('**/*',route => {
        const req = route.request(), uri = new URL(req.url());
        if (uri.origin !== origin || req.method() !== 'GET') { blocked.push(`${req.method()} ${uri.origin}`); return route.abort(); }
        const name = uri.pathname.endsWith('/') ? uri.pathname+'index.html' : uri.pathname;
        let file = path.resolve(root,`.${name}`);
        if (uri.pathname.startsWith(base) && !path.extname(uri.pathname) && !fs.existsSync(file)) file = path.join(root,base,'index.html');
        if (!file.startsWith(root+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({status:404});
        return route.fulfill({path:file,contentType:mime[path.extname(file)] ?? 'application/octet-stream'});
      });
      const page = await context.newPage(); page.setDefaultTimeout(6000); page.on('pageerror',error=>errors.push(error.message));
      const tag = `${role.toLowerCase()}-${width}-${theme}-${scale}`;
      const snap = async surface => { if (shots) { fs.mkdirSync(shots,{recursive:true}); await page.screenshot({path:path.join(shots,`${surface}-${tag}.png`)}); } };
      try {
        await page.goto(origin+base);
        const email = page.locator('form [name=email]'); await email.waitFor();
        const account = page.getByRole('button',{name:/^Account menu for/});
        const appMenu = page.getByRole('button',{name:'Menu',exact:true});
        const search = page.getByRole('button',{name:'Search',exact:true});
        assert.equal(await account.count(),0);
        await appMenu.click();
        const menu = page.locator('#portal-menu');
        assert.deepEqual(await menu.locator('nav a').allTextContents(),['User guide']);
        await page.keyboard.press('Escape'); await menu.waitFor({state:'hidden'});
        await snap('portal-signed-out');
        if (role === 'Office') await page.getByRole('button',{name:'Office',exact:true}).click();
        await email.fill(address); await page.locator('form input[type=password]').fill('demo');
        await page.locator('form button[type=submit]').click(); await account.waitFor();
        if (scale === 200) await page.addStyleTag({content:'html{font-size:200%}'});
        assert.equal(await search.evaluate(el=>el.nextElementSibling?.getAttribute('data-act')),'menu');
        const geometry = await account.evaluate(el=>({account:el.getBoundingClientRect().toJSON(),search:el.previousElementSibling.getBoundingClientRect().toJSON(),pageWidth:document.documentElement.scrollWidth}));
        assert.ok(geometry.search.right <= geometry.account.left && geometry.account.right <= width && geometry.account.width >= 44 && geometry.account.height >= 44);
        assert.equal(geometry.pageWidth,width);
        await snap('portal-signed-in');
        await appMenu.click(); assert.equal(await menu.getByText('Sign out',{exact:true}).count(),0);
        assert.equal(await menu.getByText('Profile',{exact:true}).count(),0);
        assert.equal(await menu.getByText('Finance',{exact:true}).count(),Number(role==='Office'));
        await page.keyboard.press('Escape'); await menu.waitFor({state:'hidden'});
        await account.click();
        const profile = page.getByRole('menuitem',{name:'Profile',exact:true});
        const signOut = page.getByRole('menuitem',{name:'Sign out',exact:true});
        await profile.waitFor(); await signOut.waitFor(); assert.equal(await page.getByText(/feature flags/i).count(),0);
        await snap('portal-account');
        await page.keyboard.press('Escape'); await signOut.waitFor({state:'hidden'});
        assert.equal(await account.evaluate(el=>document.activeElement===el),true);
        await account.click(); await profile.click(); await page.waitForURL('**/profile');
        await page.getByRole('heading',{name:'Your profile',exact:true}).waitFor();
        await account.click(); await signOut.click(); await email.waitFor();
        assert.equal(await account.count(),0);
        assert.deepEqual(errors,[]); assert.deepEqual(blocked,[]);
        console.log(`PASS ${tag}: real signed-in UI using local mock fixtures, separate account, Profile, Sign out, focus return and role gates`);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
