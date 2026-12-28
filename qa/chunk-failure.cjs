/**
 * A view whose chunk cannot be loaded must say so, not go blank.
 *
 * The guest entries import the app chunk dynamically. A deploy replaces the
 * hashed names, so a page open across a deploy, or a request that fails on the
 * way, leaves that import rejected and nothing mounts. This check serves the
 * built Portal from disk at its own origin, blocks the app chunk, and reads what
 * the visitor sees. It then checks the one guarded reload for a stale page.
 *
 *   node qa/chunk-failure.cjs deploy
 */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(process.argv[2] ?? 'deploy');
const origin = 'https://colourstrings-portal-staging.pages.dev';
const shots = process.env.PORTAL_CHUNK_SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const mime = { '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.html': 'text/html', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp' };
const APP_CHUNK = /\/assets\/main-[^/]+\.js$/;
const ROUTE = '/explore/staff/';

function resolveAsset(url) {
  const rules = fs.readFileSync(path.join(root, '_redirects'), 'utf8').split('\n').map(l => l.trim().split(/\s+/));
  const rule = rules.find(([from]) => from && (from.endsWith('*') ? url.pathname.startsWith(from.slice(0, -1)) : from === url.pathname));
  if (rule && rule[2] !== '200') return { status: +rule[2], headers: { location: rule[1] } };
  const file = path.resolve(root, '.' + (rule?.[1] ?? url.pathname));
  const dist = (rule?.[1] ?? url.pathname).endsWith('/') ? path.join(file, 'index.html') : file;
  if (!dist.startsWith(root + path.sep) || !fs.existsSync(dist) || !fs.statSync(dist).isFile()) return { status: 404, contentType: 'text/html', body: 'Not found' };
  return { status: 200, contentType: mime[path.extname(dist)] || 'application/octet-stream', body: fs.readFileSync(dist) };
}

const stateOf = page => page.evaluate(() => {
  const alert = document.querySelector('[role="alert"]');
  return {
    heading: (alert?.querySelector('h1')?.textContent ?? '').trim(),
    text: (alert?.textContent ?? '').replace(/\s+/g, ' ').trim(),
    buttons: [...(alert?.querySelectorAll('button') ?? [])].map(b => b.textContent.trim()),
    bodyText: document.body.innerText.replace(/\s+/g, ' ').trim(),
    leftover: document.querySelectorAll('#app > :not([data-view-unavailable])').length,
  };
});

(async () => {
  const browser = await chromium.launch();
  const open = async ({ blockChunk = false } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const blocked = [];
    await ctx.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (blockChunk && APP_CHUNK.test(url.pathname)) { blocked.push(url.pathname); return route.abort('failed'); }
      const asset = resolveAsset(url);
      return route.fulfill({ status: asset.status, headers: asset.headers, contentType: asset.contentType, body: asset.body });
    });
    return { ctx, blocked };
  };
  try {
    // The page the visitor normally sees, so the state cannot be mistaken for the app.
    {
      const { ctx } = await open();
      const page = await ctx.newPage();
      page.setDefaultTimeout(10000);
      await page.goto(origin + ROUTE, { waitUntil: 'load' });
      await page.getByRole('heading', { name: 'Nell Wrenford', exact: true }).waitFor();
      assert.equal(await page.locator('[role="alert"]').count(), 0, 'A healthy page must not show the unavailable state');
      await ctx.close();
    }

    // A blocked app chunk: one clear line and a Reload button, never a blank page.
    {
      const { ctx, blocked } = await open({ blockChunk: true });
      const page = await ctx.newPage();
      page.setDefaultTimeout(10000);
      await page.goto(origin + ROUTE, { waitUntil: 'load' });
      await page.getByRole('alert').waitFor();
      const state = await stateOf(page);
      assert.ok(blocked.length >= 1, 'The app chunk was never requested, so the check blocked nothing');
      assert.equal(state.heading, 'This view is unavailable.', 'The state names the view');
      assert.match(state.text, /This view is unavailable\.\s*Reload$/, 'The state offers Reload');
      assert.deepEqual(state.buttons, ['Reload'], 'Exactly one Reload button');
      assert.ok(state.bodyText.length > 20, 'The page is not blank');
      assert.equal(state.leftover, 0, 'Nothing half-built is left behind');
      if (shots) await page.screenshot({ path: path.join(shots, 'chunk-blocked-390.png') });

      // The button is a real way back, and pressing it does not loop.
      let navigations = 0;
      page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations++; });
      const navigated = page.waitForEvent('framenavigated', { predicate: frame => frame === page.mainFrame() });
      await page.getByRole('button', { name: 'Reload', exact: true }).click();
      await navigated;
      await page.getByRole('alert').waitFor();
      assert.equal(navigations, 1, 'Reload navigates once');
      assert.deepEqual((await stateOf(page)).buttons, ['Reload'], 'The state survives the reload rather than looping');
      await ctx.close();
    }

    // Vite would reload the page itself on a preload failure and can loop; taking the
    // event stops that, and only a view that really failed asks for a reload.
    {
      const { ctx } = await open();
      const page = await ctx.newPage();
      page.setDefaultTimeout(10000);
      await page.goto(origin + ROUTE, { waitUntil: 'load' });
      await page.getByRole('heading', { name: 'Nell Wrenford', exact: true }).waitFor();
      let navigations = 0;
      page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations++; });
      const prevented = await page.evaluate(() => {
        const event = new Event('vite:preloadError', { cancelable: true });
        window.dispatchEvent(event);
        return { prevented: event.defaultPrevented, guard: sessionStorage.getItem('cms-portal-v1:chunk-reload') };
      });
      await page.waitForTimeout(700);
      assert.equal(prevented.prevented, true, 'The page takes the preload error instead of letting Vite reload it');
      assert.equal(prevented.guard, null, 'A preload error on its own does not spend the one reload');
      assert.equal(navigations, 0, 'The page does not reload itself');
      assert.equal(await page.locator('[role="alert"]').count(), 0, 'A page that is still working keeps working');
      await ctx.close();
    }
    console.log('PASS a blocked chunk shows "This view is unavailable." with one Reload button, never a blank page, and at most one guarded reload');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
