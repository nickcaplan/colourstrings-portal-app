const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dir = path.resolve(process.argv[2] || 'deploy');
const types = {'.js':'application/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const stage = 'https://staging.colourstrings-portal.pages.dev';
const prod = 'https://colourstrings-portal.pages.dev';
const shots = process.env.PEOPLE_SHOTS;
const target = process.env.PORTAL_FINANCE_ORIGIN || stage;
assert.ok([stage,prod].includes(target));
(async () => {
  const b = await chromium.launch();
  try {
    for (const [width, scale] of [[320,200], [390,100], [1440,100]]) {
      const c = await b.newContext({viewport:{width,height:950},serviceWorkers:'block'});
      const blocked = [], errors = [];
      await c.route('**/*', r => {
        const u = new URL(r.request().url());
        if (![stage,prod].includes(u.origin) || r.request().method() !== 'GET') { blocked.push(r.request().method()); return r.abort(); }
        let f = path.resolve(dir, '.'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname));
        if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f=path.join(f,'index.html');
        if (!fs.existsSync(f) && !path.extname(u.pathname) && /^\/explore\/(staff|parents)\//.test(u.pathname)) f=path.join(dir,'explore',u.pathname.split('/')[2],'index.html');
        if (!fs.existsSync(f) && /^\/explore\/finance\/(balances|exceptions|reminders|deposits|extras|staff|bursary)\/?$/.test(u.pathname)) f=path.join(dir,'explore','finance','index.html');
        if (!f.startsWith(dir+path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return r.fulfill({status:404});
        return r.fulfill({body:fs.readFileSync(f),contentType:types[path.extname(f)]||'application/octet-stream'});
      });
      const p = await c.newPage(); p.setDefaultTimeout(3000); p.on('pageerror', e => errors.push(e.message));
      const by = name => p.getByRole('button',{name,exact:true});
      const nav = async name => { if (await by(name).waitFor({timeout:800}).then(()=>true,()=>false)) await by(name).click(); else { await by('More').click().catch(async e=>{console.log(p.url(),(await p.locator('body').innerText()).slice(0,500));throw e;}); await by(name).click(); } };
      const as = async (role, origin=target) => {await p.goto(origin+'/explore/'); await p.getByRole('link',{name:role,exact:true}).click();};
      const checkLayout = async () => {
        const trueAt = await p.locator('.local-person-form').evaluate(f=>[...f.querySelectorAll('input,select,button')].every(e=>e.getBoundingClientRect().height>=44));
        assert.ok(trueAt); assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      };
      await as('Teacher'); await by('Submit invoice').waitFor();
      if (scale===200) {
        await p.addStyleTag({content:'html{font-size:200%}body,.local-person-form{font-size:1rem!important}.local-person-form button{font-size:inherit!important}'});
        assert.deepEqual(await p.locator('#teacherInvoicePeriod').evaluate(el=>[getComputedStyle(el).fontSize,parseFloat(getComputedStyle(el).paddingRight)>=38,el.getBoundingClientRect().right<=innerWidth]),['32px',true,true]);
        if(shots)fs.mkdirSync(shots,{recursive:true});
      }
      await p.locator('#teacherInvoicePeriod').selectOption('Spring 2027, first half'); await p.locator('#teacherInvoicePeriodFull').getByText('Spring 2027, first half',{exact:true}).waitFor(); if(shots&&scale===200)await p.locator('.local-staff-invoice').screenshot({path:path.join(shots,`teacher-period-${width}-${scale}.png`)}); await by('Submit invoice').click();
      const receipt = await p.locator('#teacherInvoiceStatus').innerText();
      const queued = /^(SI-[0-9A-F]{8}) added to the review queue\. Not sent\.$/.exec(receipt);
      assert.ok(queued, 'The receipt identifies the invoice, confirms review-queue entry and says it was not sent');
      const [,id] = queued;
      await as('Finance'); const useSection=async(label,value)=>{await p.getByRole('heading',{name:'Finance',exact:true}).waitFor();const select=p.locator('#pr-section');if(await select.isVisible())await select.selectOption(value);else if(await p.locator('#pr-section-trigger').isVisible()){await p.locator('#pr-section-trigger').click();await p.locator('.dd-panel[data-finance-section-picker]').getByRole('option',{name:label,exact:true}).click();}else await by(label).click();};
      await useSection('Staff invoices','staff'); assert.equal(await p.locator('input[type=file]').count(),0); const row=p.locator('#pr-si-queue li').filter({hasText:id});
      await row.locator('.chip').getByText('Submitted',{exact:true}).waitFor();
      const link = row.getByRole('link',{name:`Open invoice PDF ${id}`});
      const bytes = Buffer.from((await link.getAttribute('href')).split(',')[1],'base64');
      for (const expected of ['Not a payment request. Do not pay.','(Teacher)','Pay period: Spring 2027, first half',id,'85.00']) assert.ok(bytes.includes(expected),expected);
      assert.ok(!bytes.includes('Student Name'));
      if (shots && width===390) fs.writeFileSync(path.join(shots,'verified-staff-invoice.pdf'),bytes);
      await row.getByRole('button',{name:'Start review',exact:true}).click(); await row.getByRole('button',{name:'Mark reviewed',exact:true}).click();
      const sectionURL = p.url();
      assert.equal(new URL(sectionURL).pathname, '/explore/finance/staff/');
      const refreshed = await p.reload(); assert.equal(refreshed?.status(), 200); assert.equal(p.url(), sectionURL);
      await row.getByText('Reviewed',{exact:true}).waitFor();
      await row.getByText('£85.00',{exact:true}).waitFor(); assert.deepEqual(Buffer.from((await link.getAttribute('href')).split(',')[1],'base64'),bytes); await p.locator('#pr-si-filter').selectOption('Autumn 2026, second half'); assert.equal(await row.count(),0);
      await useSection('Family balances','balances'); await p.locator('#pr-ar-query').fill('EX-104'); const invoiceDetails=p.locator('.pr-compact-row summary:visible');if(await invoiceDetails.count())await invoiceDetails.click();await by('Open reminder').click();
      await p.getByText('Instalments and matched payments',{exact:true}).click();
      const ledger=p.locator('.pr-ledger'); assert.equal(await ledger.getByText(/Bank match/).count(),4); await ledger.getByText('£108.00 · Due now',{exact:true}).waitFor(); await ledger.getByText('£108.00 · Not yet due',{exact:true}).waitFor();
      if(shots) {fs.mkdirSync(shots,{recursive:true}); await p.screenshot({path:path.join(shots,`ledger-${width}-${scale}.png`)});}
      await by('Prepare reminder').click(); await p.locator('[name=pr-contact]').first().check(); await p.locator('#pr-message').fill('Could you check the missed December instalment please?'); await p.locator('#pr-attach').check(); await by('Save reminder').click(); await p.getByText('Reminder saved. Not sent.',{exact:true}).waitFor();
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);console.log(`PASS linked fictional staff invoice and ledger ${width}px`);await c.close();
    }
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
