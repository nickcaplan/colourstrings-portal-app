// Every button icon sits on the right of its label, and reads as strongly as it.
// Usage: node qa/cta-icon-side.cjs deploy
const {chromium} = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const origin = 'https://colourstrings-portal-staging.pages.dev';
const root = path.resolve(process.argv[2] || 'deploy');
const mime = {'.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.ico': 'image/x-icon', '.webp': 'image/webp'};
const routes = ['/explore/', '/explore/staff/', '/explore/staff/register/2026-12-12', '/explore/staff/timetable', '/explore/staff/notes', '/explore/staff/registers', '/explore/staff/people', '/explore/finance/', '/explore/finance/staff/', '/explore/parents/', '/explore/parents/messages', '/explore/parents/timetable', '/explore/admissions/'];
// Back controls keep the established left arrow; icon-only buttons have no label to sit beside.
// Guest role choices are navigation rows, not buttons covered by the CTA placement rule.
const allowedLeft = ['.finance-profile-back', '.ad-back', '.ad-paused-back', '.hd-back', '.hd-icon', '.hd-avatar', '.overlay-close', '.dd-close', '.portal-menu-control', '.sheetx', '.guest-roles > a.chg'];
function fileFor(p) {
  const pathname = /^\/explore\/finance\/[^/]+\/?$/.test(p) ? '/explore/finance/' : p;
  let file = path.join(root, pathname, pathname.endsWith('/') ? 'index.html' : '');
  if ((!fs.existsSync(file) || !fs.statSync(file).isFile()) && !path.extname(pathname) && /^\/explore\/(staff|parents|admissions)\//.test(pathname))
    file = path.join(root, pathname.split('/').slice(0, 3).join('/'), 'index.html');
  return file.startsWith(root + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile() ? file : null;
}
const inspect = (allowed) => {
  const found = [];
  for (const el of document.querySelectorAll('button, a.chg, a.bigbtn, a.notebtn, a.absence')) {
    if (allowed.some(sel => el.matches(sel))) continue;
    const box = el.getBoundingClientRect();
    if (box.width < 2 || box.height < 2 || !el.checkVisibility()) continue;
    const svgs = [...el.querySelectorAll('svg')].filter(s => s.checkVisibility());
    if (!svgs.length) continue;
    const textRects = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.nodeValue.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      textRects.push(...[...range.getClientRects()].filter(r => r.width > 1 && r.height > 1));
    }
    if (!textRects.length) continue;
    if (!el.innerText.replace(/[\d\s]/g, '')) continue;
    const labelRight = Math.max(...textRects.map(r => r.right));
    const labelLeft = Math.min(...textRects.map(r => r.left));
    const labelTop = Math.min(...textRects.map(r => r.top));
    const labelBottom = Math.max(...textRects.map(r => r.bottom));
    const labelColour = getComputedStyle(el).color;
    const rgb = c => (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    const lum = c => { const [r, g, b] = rgb(c).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const behind = node => { for (let n = node; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return c; } return 'rgb(255, 255, 255)'; };
    const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
    const lastRect = textRects.reduce((a, b) => (b.bottom > a.bottom ? b : a));
    const lastTop = lastRect.top, lastBottom = lastRect.bottom, lastRight = lastRect.right;
    for (const svg of svgs) {
      const s = svg.getBoundingClientRect();
      const stroke = getComputedStyle(svg).color || getComputedStyle(svg).stroke;
      const unionLeft = Math.min(labelLeft, s.left);
      const unionRight = Math.max(labelRight, s.right);
      found.push({
        text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40),
        gap: Math.round((s.left - lastRight) * 10) / 10,
        iconRightOfLabel: s.left >= labelRight - 1,
        insideButton: s.left >= box.left - 0.5 && s.right <= box.right + 0.5,
        pairOffCentre: Math.round(((unionLeft + unionRight) / 2 - (box.left + box.right) / 2) * 10) / 10,
        iconBesideLabel: s.top >= lastTop - 8 && s.top <= lastBottom,
        faint: stroke !== labelColour && contrast(stroke, behind(svg)) < 3,
        stroke, labelColour, on: behind(svg), ratio: Math.round(contrast(stroke, behind(svg)) * 10) / 10,
      });
    }
  }
  return found;
};
(async () => {
  const browser = await chromium.launch();
  const problems = [];
  let checked = 0;
  try {
    for (const [width, height, zoom] of [[390, 844, 0], [1440, 900, 0], [320, 800, 200]]) {
      const ctx = await browser.newContext({viewport: {width, height}, hasTouch: width < 700, serviceWorkers: 'block'});
      await ctx.route('**/*', r => {
        const req = r.request(), u = new URL(req.url());
        if (req.method() !== 'GET' || u.origin !== origin) return r.abort();
        const file = fileFor(u.pathname);
        return file ? r.fulfill({path: file, contentType: mime[path.extname(file)] || 'application/octet-stream'}) : r.fulfill({status: 404});
      });
      const page = await ctx.newPage();
      page.setDefaultTimeout(6000);
      for (const route of routes) {
        await page.goto(origin + route, {waitUntil: 'load'});
        if (zoom) await page.addStyleTag({content: `html{font-size:${zoom}%}`});
        await page.waitForTimeout(250);
        const rows = await page.evaluate(inspect, allowedLeft);
        for (const row of rows) {
          checked++;
          if (!row.iconRightOfLabel) problems.push(`${width}px ${route}: "${row.text}" icon is not to the right of its label`);
          if (!(row.gap >= 3 && row.gap <= 16)) problems.push(`${width}px ${route}: "${row.text}" icon gap ${row.gap}px is not a normal small gap`);
          if (Math.abs(row.pairOffCentre) > 2) problems.push(`${width}px ${route}: "${row.text}" label and icon are ${row.pairOffCentre}px off centre together`);
          if (!row.iconBesideLabel) problems.push(`${width}px ${route}${zoom ? ` at ${zoom}% text` : ''}: "${row.text}" icon is not on the label's last line`);
          if (!row.insideButton) problems.push(`${width}px ${route}: "${row.text}" icon escapes its button`);
          if (row.faint) problems.push(`${width}px ${route}: "${row.text}" icon ${row.stroke} on ${row.on} (${row.ratio}:1) is fainter than the label ${row.labelColour}`);
        }
      }
      await ctx.close();
    }
  } finally { await browser.close(); }
  assert.ok(checked > 0, `No visible button icons were measured across ${routes.length} routes at the configured viewport sizes; failing closed because the candidate UI may not have rendered.`);
  assert.deepEqual(problems, []);
  console.log(`PASS every button icon follows its words with a small gap, centred with the label and as strong: ${checked} icons across ${routes.length} routes at 390 and 1440, and at 320 with 200% text`);
})().catch(error => { console.error(error); process.exitCode = 1; });
