// Browser regression checks for the guide: mobile touch menu and theme toggle.
// Runs against a local static server by default; set BASE_URL to check a deployed site.
// Requires: npm install && npx playwright install chromium
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIME = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };

let server, baseURL = process.env.BASE_URL;
if (!baseURL) {
  server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    let p = path.join(root, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname));
    if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end("nope"); return; }
    res.writeHead(200, { "content-type": MIME[path.extname(p)] || "application/octet-stream" });
    fs.createReadStream(p).pipe(res);
  });
  await new Promise(r => server.listen(0, r));
  baseURL = `http://127.0.0.1:${server.address().port}/`;
}

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
  return ok;
};

const UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
const browser = await chromium.launch();

// Real touch swipe via CDP touch events (not synthetic JS scrolling).
async function touchSwipe(page, x, yFrom, yTo) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: yFrom }] });
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: yFrom + ((yTo - yFrom) * i) / steps }] });
    await new Promise(r => setTimeout(r, 16));
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

try {
  // --- 1. Mobile menu: open by tap, scroll the chapter document by touch, navigate, reopen, close
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    userAgent: UA, colorScheme: "light",
  });
  const page = await ctx.newPage();
  await page.goto(baseURL, { waitUntil: "load" });

  const menu = page.getByRole('dialog',{name:'Menu'}), search = page.getByRole('dialog',{name:'Search'});
  const openMenu = () => page.tap('#nav-toggle');
  const openSearch = () => page.tap('#search-toggle');
  await openMenu();
  check('phone opens chapters as a page, not a modal or drawer', await menu.evaluate(el=>el.classList.contains('menu-document')&&!el.matches(':modal')));
  check('the article is hidden and the chapter document can scroll', !await page.locator('main').isVisible() && await page.evaluate(()=>getComputedStyle(document.documentElement).overflowY!=='hidden'&&document.documentElement.scrollHeight>innerHeight));
  check('the index shows each chapter group without paging', JSON.stringify(await menu.getByRole('heading',{level:3}).allTextContents())===JSON.stringify(['Start here','For teachers','For the office','For parents']) && await menu.locator('nav section a').count()===await page.evaluate(()=>window.GUIDE_INDEX.length));
  check('opening places focus on Close', await menu.getByRole('button',{name:'Close'}).evaluate(el=>el===document.activeElement));
  const beforeSwipe = await page.evaluate(()=>scrollY);
  await touchSwipe(page,150,420,160);
  await page.waitForFunction(y=>scrollY>y,beforeSwipe);
  check('real touch scrolls the page without moving the menu itself', await menu.evaluate(el=>el.scrollTop===0));
  const chapterLink = menu.getByRole('link',{name:'View invoices',exact:true});
  await chapterLink.focus();
  check('a late chapter can be focused by keyboard without clipping', await chapterLink.evaluate(el=>{const r=el.getBoundingClientRect(), head=el.closest('dialog').querySelector('.guide-panel-head').getBoundingClientRect();return el===document.activeElement&&r.top>=head.bottom&&r.bottom<=innerHeight+1;}));
  await chapterLink.press('Enter');
  await page.waitForURL(/\/parent-invoices(?:\.html)?$/);
  await page.waitForFunction(()=>document.querySelector('main h1')===document.activeElement);
  check('direct chapter navigation focuses the destination heading', await page.locator('main h1').evaluate(el=>el===document.activeElement));
  await page.goBack();
  check('Back returns to content rather than reopening Menu', !await menu.isVisible());
  await openMenu();
  await menu.getByRole('link',{name:'Home and reporting an absence',exact:true}).tap();
  await page.waitForURL(/\/parent-home(?:\.html)?$/);
  await page.waitForFunction(()=>document.querySelector('main h1')===document.activeElement);
  check('touch chapter navigation keeps focus on a quiet heading', await page.locator('main h1').evaluate(el=>getComputedStyle(el).outlineStyle==='none'));
  await page.keyboard.press('Tab');
  check('the next control shows a visible keyboard focus ring', await page.evaluate(()=>{const el=document.activeElement; return el.matches('main a:focus-visible')&&getComputedStyle(el).outlineStyle!=='none';}));
  await page.goBack();
  await page.waitForURL(baseURL);
  await openMenu();
  await menu.getByRole('button',{name:'Close'}).tap();
  await menu.waitFor({state:'hidden'});
  check('explicit Close returns focus', await page.locator('#nav-toggle').evaluate(el=>el===document.activeElement));
  await openMenu();
  await page.tap('#theme-toggle');
  check('tap switches to dark', (await page.locator('html').getAttribute('data-theme'))==='dark');
  await page.reload({waitUntil:'load'});
  check('theme persists across reload', (await page.locator('html').getAttribute('data-theme'))==='dark');
  await openSearch();
  const query = page.locator('#nav-search');
  check('phone Search initially focuses the field and suggests pages', await query.evaluate(el=>el===document.activeElement) && await search.getByRole('option').count()===4);
  await query.pressSequentially('absen',{delay:20});
  const firstSug = await search.getByRole('option').first().locator('.sug-title').textContent();
  check('best suggestion matches the query', /absence/i.test(firstSug), firstSug);
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
  await page.waitForURL('**/parent-home.html');
  check('keyboard Enter opens the highlighted suggestion', !await search.isVisible());
  await openSearch(); await query.fill('regis');
  check('register query offers several pages', await search.getByRole('option').count()>=2);
  await page.keyboard.press('Escape'); await search.waitFor({state:'hidden'});
  check('Escape closes Search and restores focus', await page.locator('#search-toggle').evaluate(el=>el===document.activeElement));
  await openSearch(); await query.fill('room');
  await search.getByRole('option').first().tap();
  await page.waitForURL(/office-rooms|teacher-timetable|parent-timetable/);
  check('tapping a suggestion navigates', !await search.isVisible());

  // --- 3c. Guide readers must follow the same public build these steps describe.
  const publicChooser = "https://colourstrings-portal.pages.dev/explore/";
  const portalPages = ["index.html", "getting-started.html", "teacher-register.html", "office-dashboard.html", "parent-home.html", "teacher-invoices.html", "parent-invoices.html", "office-finance.html"];
  const linkProbe = await ctx.newPage();
  for (const file of portalPages) {
    await linkProbe.goto(new URL(file, baseURL).href);
    const { footer, body, admissions } = await linkProbe.$$eval('main a[href]', links => {
      const explore = links.filter(a => new URL(a.href).pathname.startsWith('/explore/'));
      const isAdmissions = a => new URL(a.href).pathname === '/explore/admissions/guide/';
      return {
        footer: explore.filter(a => a.closest('footer')).map(a => a.href),
        body: explore.filter(a => !a.closest('footer') && !isAdmissions(a)).map(a => a.href),
        admissions: explore.filter(isAdmissions).map(a => a.href),
      };
    });
    check(`${file} uses the checked Explore site`,
      footer.length === 1 && footer[0] === publicChooser && body.length > 0 && body.every(u => u === publicChooser),
      [...footer, ...body].join(", "));
    if (file === "getting-started.html") check("Admissions guide uses the canonical Portal host",
      admissions.length === 1 && admissions[0] === publicChooser + "admissions/guide/", admissions.join(", "));
  }
  await linkProbe.close();

  await page.reload({ waitUntil: "load" });
  const brandIs = (view, mode) => view.locator(`.brand-${mode}`).evaluate((el, mode) => el.complete && el.naturalWidth > 0 && el.getBoundingClientRect().width > 0 && el.parentElement.querySelector(`.brand-${mode === "dark" ? "light" : "dark"}`).getBoundingClientRect().width === 0, mode);
  check("mobile shows the dark logo after reload", await brandIs(page, "dark"));
  await openMenu(); await page.tap("#theme-toggle");
  await menu.getByRole('button',{name:'Close'}).tap(); await menu.waitFor({state:'hidden'});
  check("mobile switches back to the light logo", await brandIs(page, "light"));
  await page.goto(new URL('teacher-register.html', baseURL).href);
  const figure = page.locator('.guide-shot').first();
  await figure.scrollIntoViewIfNeeded();
  const activeImage = (container, variant) => container.locator(`img[src$="--${variant}.webp"]:visible`).evaluate(async img => {
    await img.decode();
    return img.naturalWidth > 0 && img.getBoundingClientRect().width > 0;
  });
  check("phone shows its light screenshot first", await activeImage(figure.locator('.shot-mobile'), 'mobile-light') && !(await figure.locator('.shot-desktop').isVisible()));
  await figure.locator('[data-shot-view="desktop"]').tap();
  check("phone can switch to the desktop screenshot", await activeImage(figure.locator('.shot-desktop'), 'desktop-light') && !(await figure.locator('.shot-mobile').isVisible()));
  await figure.locator('[data-shot-view="mobile"]').tap();
  check("phone can switch back to the mobile screenshot", await activeImage(figure.locator('.shot-mobile'), 'mobile-light'));
  await openMenu(); await page.tap('#theme-toggle');
  await menu.getByRole('button',{name:'Close'}).tap(); await menu.waitFor({state:'hidden'});
  check("theme switch picks the dark phone capture", await activeImage(figure.locator('.shot-mobile'), 'mobile-dark'));
  await figure.locator('[data-shot-view="desktop"]').tap();
  check("theme switch picks the dark desktop capture", await activeImage(figure.locator('.shot-desktop'), 'desktop-dark'));
  await page.goto(new URL('getting-started.html', baseURL).href);
  const chooser = page.locator('.guide-shot').filter({ has: page.getByAltText(/Explore Colourstrings/) });
  check("Getting started shows the chooser and separate account-menu figure", await chooser.count() === 1 && await page.locator('.guide-shot').filter({ has: page.getByAltText(/Switch view panel showing/) }).count() === 1);
  check("chooser guide lists all five roles", (await page.locator('main .steps').first().innerText()).includes('Teacher, Office, Finance, Parent or Admissions'));
  check("chooser mobile image decodes", await activeImage(chooser.locator('.shot-mobile'), 'mobile-dark'));
  await chooser.locator('[data-shot-view="desktop"]').tap();
  check("chooser desktop image decodes", await activeImage(chooser.locator('.shot-desktop'), 'desktop-dark'));
  const guideTruth=[
    ['parent-messages.html','Save message','No recipient is notified.',1],
    ['parent-messages.html','Save reply','No recipient is notified.',1],
    ['parent-invoices.html','Save message','does not notify Finance',1],
    ['parent-home.html','Save absence report','No notification is sent',1],
    ['teacher-messages.html','Save message','Nothing is sent.',1],
    ['teacher-notes.html','Save message','Nothing is delivered.',1],
    ['office-finance.html','Save reminder','Nothing is sent.',1],
  ];
  for(const [file,control,condition,count] of guideTruth){
    await page.goto(new URL(file,baseURL).href);
    const main=page.locator('main');
    const text=await main.innerText();
    check(`${file} shows the actual local action and disclosure`, await main.getByText(control,{exact:true}).count()===count && text.includes(condition) && !/teachers? (are|is) told straight away|write your reply and send|then Send\b/.test(text));
  }

  await ctx.close();

  // --- 3. Dark default follows the device (fresh profile, no stored choice)
  const ctxDark = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: UA, colorScheme: "dark" });
  const pd = await ctxDark.newPage();
  await pd.goto(baseURL, { waitUntil: "load" });
  check("dark device starts in dark mode", (await pd.$eval("html", el => el.getAttribute("data-theme"))) === "dark", "prefers-color-scheme");
  for (const chapter of ['index.html','getting-started.html','office-people.html','office-rooms.html']) {
    await pd.goto(new URL(chapter,baseURL).href);
    const underlines=await pd.locator('main a:visible,.page-footer a:visible').evaluateAll(anchors=>anchors.filter(a=>getComputedStyle(a).textDecorationLine.includes('underline')).length);
    check(`${chapter} renders no underlined article, screenshot or footer links`,underlines===0);
  }
  const full= pd.getByRole('link',{name:'Open full-size screenshot',exact:true});
  const footer=pd.getByRole('link',{name:'explore without signing in',exact:true});
  for (const link of [full,footer]) {
    await link.focus();
    check('Guide bottom link is a 44px CTA with keyboard focus',await link.evaluate(el=>el===document.activeElement && el.getBoundingClientRect().height>=44 && getComputedStyle(el).outlineStyle==='solid'));
  }
  await ctxDark.close();

  // --- 4. Desktop: no hamburger, sidebar visible, search filters
  const ctxDesk = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
  const pk = await ctxDesk.newPage();
  await pk.goto(baseURL, { waitUntil: "load" });
  check('desktop shows chapter contents and the Menu', await pk.locator('#sidebar').isVisible() && await pk.locator('#nav-toggle').isVisible());
  await pk.click('#search-toggle');
  await pk.fill('#nav-search','absence');
  check('desktop Search finds matching pages without editing the local chapter list', await pk.getByRole('option').count()>0 && await pk.locator('#sidebar a').count()===2);
  await pk.keyboard.press('Escape');
  check('desktop loads the light logo',await brandIs(pk,'light'));
  await pk.click('#nav-toggle'); await pk.click('#theme-toggle');
  await pk.getByRole('dialog',{name:'Menu'}).getByRole('button',{name:'Close'}).click();
  await pk.reload({ waitUntil: "load" });
  check("desktop shows the dark logo after reload", await brandIs(pk, "dark"));
  await pk.goto(new URL('teacher-register.html', baseURL).href);
  const desktopShot = pk.locator('.guide-shot').first();
  await desktopShot.scrollIntoViewIfNeeded();
  check("desktop shows its dark capture and not the phone alternate", await activeImage(desktopShot.locator('.shot-desktop'), 'desktop-dark') && !(await desktopShot.locator('.shot-mobile').isVisible()));
  await desktopShot.locator('[data-shot-view="mobile"]').click();
  check("desktop can switch to the phone capture", await activeImage(desktopShot.locator('.shot-mobile'), 'mobile-dark') && !(await desktopShot.locator('.shot-desktop').isVisible()));
  await ctxDesk.close();
} catch (e) {
  console.error("ERROR", e.message);
  results.push({ name: "run completed", ok: false, detail: e.message });
}

await browser.close();
if (server) server.close();
const failed = results.filter(r => !r.ok);
console.log(failed.length ? `\n${failed.length} check(s) failed` : "\nAll browser checks passed");
process.exit(failed.length ? 1 : 0);
