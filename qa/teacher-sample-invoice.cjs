const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const origin = 'https://colourstrings-portal-staging.pages.dev';
const root = path.resolve('deploy');
const queueKey = 'cms-portal-guest-v1:fictional-staff-invoices';
const mime = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.jpg':'image/jpeg'};
const shots = process.env.SAMPLE_INVOICE_SHOTS;

(async () => {
  const browser = await chromium.launch();
  if (shots) fs.mkdirSync(shots, {recursive:true});
  try {
    for (const [width,height,theme,zoom] of [[320,568,'light',200],[390,850,'light',100],[390,850,'dark',100],[1440,900,'light',100],[1440,900,'dark',100]]) {
      const requestsOutsideFixture = [];
      const context = await browser.newContext({viewport:{width,height},colorScheme:theme,hasTouch:width<700,serviceWorkers:'block'});
      try {
        await context.route('**/*', async route => {
          const request = route.request(), url = new URL(request.url());
          if (url.origin !== origin || request.method() !== 'GET') {
            requestsOutsideFixture.push([request.method(),url.origin]);
            return route.abort();
          }
          const routePath = url.pathname === '/explore/finance/staff/' ? '/explore/finance/' : url.pathname;
          const file = path.resolve(root, '.'+routePath+(routePath.endsWith('/')?'index.html':''));
          if (!file.startsWith(root+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({status:404});
          return route.fulfill({path:file,contentType:mime[path.extname(file)]||'application/octet-stream'});
        });
        const page = await context.newPage(), errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
        if (zoom > 100) await page.addInitScript(scale => document.addEventListener('DOMContentLoaded', () => document.documentElement.style.fontSize=`${scale}%`),zoom);
        const heading = page.getByText('Staff invoice',{exact:true});
        const form = page.locator('#teacher-sample-invoice');
        const period = form.getByRole('combobox',{name:'Pay period',exact:true});
        const add = form.getByRole('button',{name:'Add sample',exact:true});
        const savedRows = () => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '[]'),queueKey);
        const shot = async (state) => {
          if (!shots) return;
          await heading.evaluate(el => el.closest('.card').scrollIntoView({block:'start',behavior:'instant'}));
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({animations:'disabled',path:path.join(shots,`${state}-${width}-${theme}-${zoom}.png`)});
        };
        await page.goto(origin+'/explore/staff/?role=teacher');
        await add.waitFor();
        assert.equal(await period.inputValue(),'');
        assert.equal(await form.locator('input[type=file]').count(),0);
        assert.ok(await add.isDisabled());
        assert.equal(await form.locator('#teacherInvoiceScope').textContent(),'The sample invoice stays in this browser. Nothing is sent.');
        assert.equal(await add.getAttribute('aria-describedby'),'teacherInvoiceScope');
        // Verify the handler as well as the disabled button, even if a submit event is emitted.
        await form.evaluate(el => el.requestSubmit());
        assert.deepEqual(await savedRows(),[]);
        assert.ok(await form.getByRole('status').isHidden());
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.equal(await add.evaluate(el => getComputedStyle(el).fontSize),zoom===200 ? '32px' : '16px');
        const checkLabelAndIcon = async () => {
          const glyph = add.locator(':scope > svg.bi[aria-hidden="true"]');
          assert.equal(await glyph.count(),1);
          const geometry = await add.evaluate(el => {
            const text = el.querySelector(':scope > span'), icon = el.querySelector(':scope > svg');
            const range = document.createRange(); range.selectNodeContents(text);
            const label = text.getBoundingClientRect(), glyph = icon.getBoundingClientRect(), button = el.getBoundingClientRect();
            return {lines:range.getClientRects().length,gap:glyph.left-label.right,inside:glyph.right<=button.right && label.left>=button.left,centred:Math.abs((glyph.top+glyph.bottom-label.top-label.bottom)/2)<=1};
          });
          assert.equal(geometry.lines,1,'Add sample stays on one line without reducing text size');
          assert.ok(geometry.gap>=6 && geometry.inside && geometry.centred,'The icon stays beside the label inside the same button');
        };
        await checkLabelAndIcon();
        await shot('initial');
        const examplePeriod = 'Spring 2027, first half';
        await period.selectOption(examplePeriod);
        assert.ok(await add.isEnabled());
        assert.equal(await form.locator('#teacherInvoicePeriodFull').innerText(),examplePeriod);
        for (const control of [period,add]) {
          const box = await control.boundingBox();
          assert.ok(box.width>=44&&box.height>=44,'Pay period and add controls are usable touch targets');
          assert.ok(await control.evaluate(el => el.scrollWidth <= el.clientWidth),'Control label does not overflow its box');
        }
        await checkLabelAndIcon();
        await shot('selected');
        await add.click();
        const [row, ...extras] = await savedRows();
        assert.equal(extras.length,0);
        assert.equal(row.period,examplePeriod);
        assert.equal(row.sample,true);
        assert.equal(await form.getByRole('status').innerText(),`${row.id} added to the review queue. Not sent.`);
        await page.goto(origin+'/explore/finance/staff/');
        const queueRow = page.locator('#pr-si-queue li').filter({hasText:row.id});
        await queueRow.waitFor();
        await page.reload();
        await queueRow.waitFor();
        assert.deepEqual(requestsOutsideFixture,[]);
        assert.deepEqual(errors,[]);
        console.log(`PASS fictional invoice ${width}px ${theme} ${zoom}%: no default or empty-period submission, local queue only`);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
