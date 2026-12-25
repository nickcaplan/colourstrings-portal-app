const { chromium } = require("playwright");
const { createServer } = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const dir = path.resolve(__dirname, "../deploy");
const mime = {
  ".html": "text/html",
  ".css": "text/css",
  ".json": "application/json",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
};
const shots =
  process.env.PORTAL_GUEST_SHOTS ||
  path.join(require("node:os").tmpdir(), "portal-guest-proof");
fs.mkdirSync(shots, { recursive: true });
let ready = true;
let marker = true;
const server = createServer((q, r) => {
  const u = new URL(q.url, "http://localhost");
  const p = u.pathname;
  if (p === "/explore") {
    r.writeHead(302, { Location: "/explore/" }).end();
    return;
  }
  if (p === "/explore/staging-guest.json" && !marker) { r.writeHead(404).end(); return; }
  if (p === "/portal-runtime.json" && !ready) {
    r.writeHead(200, { "Content-Type": "application/json" }).end(
      '{"environment":"production"}',
    );
    return;
  }
  let f = path.join(dir, p.endsWith("/") ? p + "index.html" : p);
  if (!fs.existsSync(f) && !path.extname(p)) {
    const m = p.match(/^\/(explore\/)?(staff|parents)\//);
    if (m) f = path.join(dir, m[0], "index.html");
  }
  if (!fs.existsSync(f)) {
    r.writeHead(404, { "Content-Type": "text/html" }).end("Not found");
    return;
  }
  const h = {
    "Content-Type": mime[path.extname(f)] || "application/octet-stream",
  };
  if (p.startsWith("/explore/"))
    h["Content-Security-Policy"] =
      "default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src 'none'; form-action 'none'; object-src 'none'; base-uri 'self'";
  r.writeHead(200, h);
  fs.createReadStream(f).pipe(r);
});
(async () => {
  await new Promise(r => server.listen(0,'127.0.0.1',r)); const base=`http://127.0.0.1:${server.address().port}`;
  const browser=await chromium.launch(), errors=[]; const folder=process.env.PORTAL_COLLEAGUE_SHOTS || path.join(require("node:os").tmpdir(),"portal-colleague-shots"); fs.mkdirSync(folder,{recursive:true});
  try { for(const [width,theme] of [[320,'dark'],[390,'light'],[1440,'dark']]) {
    const c=await browser.newContext({viewport:{width,height:900},colorScheme:theme});
    await c.route('**/*',r=>new URL(r.request().url()).origin===base&&r.request().method()==='GET'?r.continue():(errors.push('nonlocal or write'),r.abort()));
    const p=await c.newPage(); p.setDefaultTimeout(4500); p.on('pageerror',e=>errors.push(e.message));
    const as=async (name)=>{await p.locator('.hd-avatar').click();await p.getByRole('menuitem',{name:'Switch view',exact:true}).click();await p.getByRole('menuitem',{name:new RegExp(name)}).click();await p.locator('.hd-avatar').waitFor();};
    const messages=()=>p.getByRole('button',{name:/^Messages/}).click();
    const visible=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
    await p.goto(base+'/explore/');await p.getByRole('link',{name:'Teacher',exact:true}).click();await p.locator('.hd-avatar').waitFor();await messages();await p.getByRole('button',{name:'New message',exact:true}).click();await p.locator('[data-act=tcto]').click();
    const lanes=p.getByRole('group',{name:'Recipient type'});
    if(!await lanes.isVisible()) await p.locator('[data-act=tcto]').click();
    await lanes.getByRole('button',{name:'Teachers',exact:true}).click();
    assert.equal(await p.getByRole('button',{name:'Save message',exact:true}).isDisabled(),true);
    assert.equal(await p.getByRole('button',{name:'Send',exact:true}).count(),0);
    const teacherChoices=await p.locator('[data-tcteacher]').evaluateAll(inputs=>inputs.map(input=>{
      const name=input.parentElement.querySelector('a.person-link')?.textContent.trim();
      if(!name || input.getAttribute('aria-label')!==`Select ${name}`) throw new Error('Recipient checkbox and separate profile link must name the same teacher');
      return name;
    }));
    const recipientRow=p.locator('.tc-groups .pcheck').filter({has:p.getByRole('checkbox',{name:'Select Idris Bellmere',exact:true})});
    assert.match(await recipientRow.getByRole('link',{name:'Idris Bellmere',exact:true}).getAttribute('href'),/\/teachers\/[^/]+$/);
    assert.ok(teacherChoices.includes('Cleo Fernwick')&&teacherChoices.includes('Idris Bellmere'));
    assert.ok(!teacherChoices.includes('Nell Wrenford'));
    assert.equal(new Set(teacherChoices).size,teacherChoices.length);
    await p.getByRole('checkbox',{name:'Select Idris Bellmere',exact:true}).check();
    assert.equal(await p.locator('[data-tcaud], [data-tcpick]').count(),0);
    await lanes.getByRole('button',{name:'Families',exact:true}).click();
    await p.locator('[data-tcpick]').first().check();
    assert.equal(await p.getByRole('button',{name:'Save message',exact:true}).isDisabled(),true);
    await p.locator('#tcSubj').fill('Family draft');await p.locator('#tcBody').fill('A local draft.');
    assert.equal(await p.getByRole('button',{name:'Save message',exact:true}).isEnabled(),true);
    if(!await lanes.isVisible()) await p.locator('[data-act=tcto]').click();
    await lanes.getByRole('button',{name:'Teachers',exact:true}).click();
    assert.equal(await p.locator('[data-tcteacher]:checked').count(),0);
    await p.getByRole('checkbox',{name:'Select Idris Bellmere',exact:true}).check();
    if(width<600) assert.ok(await visible());await p.screenshot({path:`${folder}/picker-${width}.png`,fullPage:true});
    await p.locator('#tcSubj').fill('Cover on Saturday');await p.locator('#tcBody').fill('Could you cover my lesson?');
    await p.getByRole('button',{name:'Close',exact:true}).click();await p.getByRole('button',{name:'Resume draft',exact:true}).click();assert.equal(await p.locator('#tcSubj').inputValue(),'Cover on Saturday');
    await p.getByRole('button',{name:'Save message',exact:true}).click();await p.locator('.msg-card').filter({hasText:'Cover on Saturday'}).getByText('To Idris Bellmere · Not delivered',{exact:true}).waitFor();
    await as('Idris Bellmere');await p.getByRole('button',{name:'Messages, 1 unread'}).waitFor();await messages();const received=p.locator('.msg-card').filter({hasText:'Cover on Saturday'});await received.getByText('From Nell Wrenford · Not delivered',{exact:true}).waitFor();await received.getByRole('button',{name:'Reply',exact:true}).click();
    await p.locator('#tmText').fill('Yes, I can.');await p.getByRole('button',{name:'Save message',exact:true}).click();await p.getByText('Yes, I can.',{exact:true}).waitFor();
    assert.ok(await visible());await p.screenshot({path:`${folder}/reply-${width}.png`,fullPage:true});
    await as('Cleo Fernwick');await messages();assert.equal(await p.getByText('Cover on Saturday',{exact:true}).count(),0);
    await as('Nell Wrenford');await messages();await p.getByText('Yes, I can.',{exact:true}).waitFor();await c.close();
    console.log('PASS colleague selector, family separation, draft, delivery/reply in same browser, unread badge, unrelated teacher exclusion and no overflow:',width,theme);
  } assert.deepEqual(errors,[]); } finally { await browser.close();server.close(); }
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
