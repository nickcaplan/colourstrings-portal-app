const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, devices } = require('playwright');
const origin = 'https://colourstrings-portal-staging.pages.dev';
const root = path.resolve(process.env.PORTAL_CANDIDATE || 'deploy');
const hosted = process.argv.includes('--hosted');
const shots = process.env.EXPLORE_FOCUS_SHOTS;
const mime = {'.html':'text/html','.css':'text/css','.js':'application/javascript','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'};
function route(request) {
  const pathname = new URL(request.url()).pathname;
  const resource = pathname.endsWith('/') ? `${pathname}index.html` : pathname;
  const direct = path.resolve(root,`.${resource}`);
  if (!direct.startsWith(root+path.sep)) return null;
  if(fs.existsSync(direct) && fs.statSync(direct).isFile()) return direct;
  const area = /^\/explore\/(staff|parents|finance)\/[^.]+$/.exec(pathname)?.[1];
  return area ? path.join(root,'explore',area,'index.html') : null;
}
(async()=>{
  const browser = await chromium.launch();
  try {
    for(const [device,scheme,scale] of [[devices['Pixel 7'],'dark',100],[devices['Pixel 7'],'light',200],[devices['Desktop Chrome'],'light',100]]){
      const ctx=await browser.newContext({...device,colorScheme:scheme,serviceWorkers:'block'});
      await ctx.route('**/*',intercept=>{
        const req=intercept.request();
        if(req.method()!=='GET'||new URL(req.url()).origin!==origin)return intercept.abort();
        if(hosted)return intercept.continue();
        const file=route(req);
        return file?intercept.fulfill({path:file,contentType:mime[path.extname(file)]}):intercept.fulfill({status:404});
      });
      if(scale===200)await ctx.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>document.documentElement.style.setProperty('font-size','200%','important')));
      const p=await ctx.newPage();p.setDefaultTimeout(6000);
      const toggle = p.getByRole('button',{name:'Menu',exact:true});
      const heading = p.getByRole('heading',{name:'Explore Colourstrings',exact:true});
      const outline = locator=>locator.evaluate(el=>getComputedStyle(el).outlineStyle);
      const at = async locator=>p.waitForFunction(el=>el===document.activeElement,await locator.elementHandle());
      const mode = device.hasTouch ? 'phone' : 'desktop';
      const shot=async name=>{ if(shots){fs.mkdirSync(shots,{recursive:true});await p.screenshot({path:path.join(shots,`${name}-${mode}-${scheme}-${scale}.png`)});} };
      for(const [area,location] of [['finance','/explore/finance/'],['teacher','/explore/staff/?role=teacher'],['office','/explore/staff/?role=office'],['parent','/explore/parents/?role=parent'],['admissions','/explore/admissions/']]){
        await p.goto(origin+location);
        const logo=p.locator('.portal-shared-head .hd-logo');
        await logo.waitFor();
        assert.equal(await logo.getAttribute('href'),'/explore/');
        if(device.hasTouch)await logo.tap();else await logo.press('Enter');
        await p.waitForURL(origin+'/explore/'); await heading.waitFor(); await at(heading);
        await shot(`explore-reading-focus-${area}`);
        assert.equal(await outline(heading),'none',`${area}: the Explore heading is a reading destination, not a control`);
        await p.keyboard.press('Tab');
        const teacher=p.getByRole('navigation',{name:'Choose a role'}).getByRole('link',{name:'Teacher',exact:true});
        await at(teacher); assert.equal(await outline(teacher),'solid','Tab from the heading must show the first role link focus');
        await shot('explore-real-keyboard-focus');
      }
      await p.goto(origin+'/explore/staff/?role=office'); await toggle.press('Enter');
      await p.locator('#portal-menu').getByRole('link',{name:'People',exact:true}).press('Enter');
      await p.getByRole('heading',{name:'People and roles',exact:true}).waitFor();
      const reading=p.locator('.content[tabindex="-1"]'); await at(reading); assert.equal(await outline(reading),'none');
      await p.keyboard.press('Tab');
      const add=p.getByRole('button',{name:'Add pupil',exact:true});await at(add);assert.equal(await outline(add),'solid');
      await ctx.close(); console.log(`PASS Explore reading focus and real control focus: ${mode} ${scheme} ${scale}%`);
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
