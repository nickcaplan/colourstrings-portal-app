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
  // --- 1. Mobile menu: open by tap, scroll by real touch swipe, tap last item, reopen, close
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    userAgent: UA, colorScheme: "light",
  });
  const page = await ctx.newPage();
  await page.goto(baseURL, { waitUntil: "load" });

  // Simulate a taller header on a phone (including a change while the menu is open).
  const headerClear = () => page.evaluate(() => {
    const header = document.querySelector('.topbar').getBoundingClientRect();
    const nav = document.querySelector('#sidebar').getBoundingClientRect();
    const first = document.querySelector('#sidebar a').getBoundingClientRect();
    return nav.top >= header.bottom && first.top >= header.bottom && first.bottom <= nav.bottom;
  });
  await page.addStyleTag({ content: '.topbar { padding-block: 33px !important; }' });
  await page.tap("#nav-toggle");
  await page.waitForTimeout(200);
  check("first menu item fully clears a taller header", await headerClear());
  await page.addStyleTag({ content: '.topbar { padding-block: 39px !important; }' });
  await page.waitForTimeout(100);
  check("menu follows a header that grows while open", await headerClear());
  check("menu opens on tap", await page.$eval("#sidebar", el => el.classList.contains("open") && getComputedStyle(el).display !== "none"));
  check("page behind is scroll-locked while open", await page.$eval("body", el => getComputedStyle(el).overflow === "hidden"));

  const before = await page.$eval("#sidebar", el => el.scrollTop);
  await touchSwipe(page, 200, 700, 150);
  await page.waitForTimeout(250);
  const after = await page.$eval("#sidebar", el => el.scrollTop);
  check("menu scrolls with a real touch swipe", after > before + 100, `scrollTop ${before} -> ${after}`);

  // swipe again if needed, then the last Parents link must be reachable and tappable
  const last = page.locator('#sidebar a', { hasText: "Messages" }).last();
  const lastInPanel = () => last.evaluate(el => {
    const r = el.getBoundingClientRect(), panel = el.closest('nav').getBoundingClientRect();
    return r.top >= panel.top && r.bottom <= panel.bottom && r.bottom <= innerHeight;
  });
  if (!(await lastInPanel())) { await touchSwipe(page, 200, 700, 150); await page.waitForTimeout(250); }
  check("last menu item wholly visible after swiping", await lastInPanel(), await last.textContent());
  const closeMenu = page.getByRole('button', {name: 'Close the guide menu'});
  check("drawn X stays visible after swiping", await closeMenu.locator('.menu-close-icon').isVisible() && !(await closeMenu.locator('.menu-open-icon').isVisible()));
  await closeMenu.tap();
  check("tap on X closes the scrolled menu and releases page scroll", !(await page.locator('#sidebar').isVisible()) && await page.locator('body').evaluate(el => !el.classList.contains('nav-open')));
  await page.getByRole('button', {name: 'Open the guide menu'}).tap();
  check("reopening returns to the first item", await last.evaluate(el => el.closest('nav').scrollTop === 0) && await headerClear());
  await touchSwipe(page, 200, 700, 150);
  await page.waitForTimeout(250);
  await last.tap();
  await page.waitForTimeout(400);
  check("tapping a menu page navigates", page.url().includes("parent-messages.html"), page.url());
  check("menu closed after navigating", await page.$eval("#sidebar", el => !el.classList.contains("open")));

  await page.tap("#nav-toggle");
  await page.waitForTimeout(150);
  const reopened = await page.$eval("#sidebar", el => el.classList.contains("open"));
  await page.tap("#nav-toggle");
  await page.waitForTimeout(150);
  const closed = await page.$eval("#sidebar", el => !el.classList.contains("open"));
  check("menu reopens and closes", reopened && closed);

  // --- 2. Theme toggle on phone: drawn icons, both modes, persistence
  const moonVisible = () => page.$eval("#theme-toggle .icon-moon", el => getComputedStyle(el).display !== "none");
  const sunVisible = () => page.$eval("#theme-toggle .icon-sun", el => getComputedStyle(el).display !== "none");
  check("light mode shows the moon icon", await moonVisible() && !(await sunVisible()));
  check("no character fallback in the button", (await page.$eval("#theme-toggle", el => el.textContent.trim())) === "");
  await page.tap("#theme-toggle");
  await page.waitForTimeout(150);
  check("tap switches to dark with the sun icon", (await page.$eval("html", el => el.getAttribute("data-theme"))) === "dark" && await sunVisible() && !(await moonVisible()));
  await page.reload({ waitUntil: "load" });
  check("theme persists across reload", (await page.$eval("html", el => el.getAttribute("data-theme"))) === "dark");
  // --- 3b. Search suggestions as you type (keyboard on the same phone profile)
  await page.goto(baseURL, { waitUntil: "load" });
  await page.click("#nav-search");
  await page.locator("#nav-search").pressSequentially("absen", { delay: 20 });
  await page.waitForTimeout(200);
  check("suggestions appear as you type", await page.$eval("#search-suggestions", el => !el.hidden && el.querySelectorAll(".suggestion").length > 0));
  const firstSug = await page.$eval("#search-suggestions .suggestion .sug-title", el => el.textContent);
  check("best suggestion matches the query", /absence/i.test(firstSug), firstSug);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  check("keyboard Enter opens the highlighted suggestion", page.url().includes("parent-home.html"), page.url());
  await page.click("#nav-search");
  await page.locator("#nav-search").pressSequentially("regis", { delay: 20 });
  await page.waitForTimeout(200);
  const sugCount = await page.$eval("#search-suggestions", el => el.querySelectorAll(".suggestion").length);
  check("register query offers several pages", sugCount >= 2, sugCount + " suggestions");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
  check("Escape closes the suggestions", await page.$eval("#search-suggestions", el => el.hidden));

  // touch tap on a suggestion
  await page.click("#nav-search");
  await page.locator("#nav-search").pressSequentially("room", { delay: 20 });
  await page.waitForTimeout(200);
  await page.tap("#search-suggestions .suggestion >> nth=0");
  await page.waitForTimeout(400);
  check("tapping a suggestion navigates", /office-rooms|teacher-timetable|parent-timetable/.test(page.url()), page.url());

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
  await page.tap("#theme-toggle");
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
  await page.tap('#theme-toggle');
  check("theme switch picks the dark phone capture", await activeImage(figure.locator('.shot-mobile'), 'mobile-dark'));
  await figure.locator('[data-shot-view="desktop"]').tap();
  check("theme switch picks the dark desktop capture", await activeImage(figure.locator('.shot-desktop'), 'desktop-dark'));
  await page.goto(new URL('getting-started.html', baseURL).href);
  const chooser = page.locator('.guide-shot').filter({ has: page.getByAltText(/Explore Colourstrings/) });
  check("Getting started shows the chooser and separate account-menu figure", await chooser.count() === 1 && await page.locator('.guide-shot').filter({ has: page.getByAltText(/account menu showing/) }).count() === 1);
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
  await ctxDark.close();

  // --- 4. Desktop: no hamburger, sidebar visible, search filters
  const ctxDesk = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
  const pk = await ctxDesk.newPage();
  await pk.goto(baseURL, { waitUntil: "load" });
  check("desktop shows the sidebar without the hamburger",
    (await pk.$eval("#nav-toggle", el => getComputedStyle(el).display === "none")) &&
    (await pk.$eval("#sidebar", el => getComputedStyle(el).display !== "none")));
  await pk.fill("#nav-search", "absence");
  await pk.waitForTimeout(150);
  const hits = await pk.$$eval("#sidebar a", as => as.filter(a => getComputedStyle(a).display !== "none" && a.closest("li").offsetParent !== null).length);
  check("search filters the menu", hits > 0 && hits < 6, `${hits} visible entries`);
  check("desktop loads the light logo", await brandIs(pk, "light"));
  await pk.click("#theme-toggle");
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
