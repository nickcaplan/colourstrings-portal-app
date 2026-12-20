import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {extname,join,resolve,sep} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('deploy'), shots=process.env.PARENT_INVOICE_SHOTS, guest=process.argv.includes('--guest');
if(shots) await mkdir(shots,{recursive:true});
const mime={'.json':'application/json','.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.ico':'image/x-icon'};
const routes=(await readFile(resolve(root,'_redirects'),'utf8')).split('\n').map(l=>l.trim()).filter(l=>l&&!l.startsWith('#')).map(l=>l.split(/\s+/));
const server=createServer(async(req,res)=>{
 try {
  const name=new URL(req.url,'http://localhost').pathname;
  const rule=routes.find(([from])=>from.endsWith('*')?name.startsWith(from.slice(0,-1)):from===name);
  if(rule&&rule[2]!=='200')return res.writeHead(Number(rule[2]),{Location:rule[1]}).end();
  const target=rule?.[1]??name;
  const full=resolve(root,`.${target.endsWith('/')?target+'index.html':target}`);
  if(!full.startsWith(root+sep)) return res.writeHead(404).end();
  const body=await readFile(full);
  // Include a not-yet-due example only in this local test response.
  const data=!guest&&full.endsWith('.js')&&body.includes('FAM-309')?body.toString().replace(/(id:["`']FAM-309["`'][^}]+dueNow:)10400/,(_m,prefix)=>prefix+'0'):body;
  res.writeHead(200,{'Content-Type':mime[extname(full)]||'application/octet-stream'}).end(data);
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r)); const origin=`http://127.0.0.1:${server.address().port}`;
const canonical = process.env.PORTAL_INVOICE_ORIGIN;
const localOrigin = origin;
const browserOrigin = canonical || localOrigin;
const intercept = r => { const url = new URL(r.request().url()); if (url.origin !== browserOrigin || r.request().method() !== 'GET') return r.abort(); if (!canonical) return r.continue(); return fetch(localOrigin + url.pathname + url.search, {redirect:'manual'}).then(async response => r.fulfill({status:response.status, headers:Object.fromEntries(response.headers), body:Buffer.from(await response.arrayBuffer())})); };
const b=await chromium.launch();const faults=[];
try{
 for(const [width,dark,large] of [[320,false,false],[320,true,true],[390,false,true],[390,true,false],[1440,false,false]]){
  const c=await b.newContext({viewport:{width,height:850},colorScheme:dark?'dark':'light',isMobile:width<600,hasTouch:width<600});
  await c.route('**/*',intercept);
  const p=await c.newPage();p.setDefaultTimeout(5000);p.on('pageerror',e=>faults.push(e.message));
  const q=s=>p.locator(s), f=q('.parent-invoices'), scale=async()=>{if(large)await f.evaluate(root=>{const nodes=[...root.querySelectorAll('h2,h3,p,dt,dd,label,small,input,textarea,button,summary,strong,.invoice-row-title span,.invoice-row-status span,.invoice-row-status')];const sizes=nodes.map(n=>parseFloat(getComputedStyle(n).fontSize));nodes.forEach((n,i)=>n.style.fontSize=`${2*sizes[i]}px`);});};
  const fit=()=>f.evaluate(el=>document.documentElement.scrollWidth<=innerWidth&&el.scrollWidth<=el.clientWidth);
  const login=async name=>{await q('[name=email]').fill(`${name}@example.co.uk`);await q('[name=password]').fill('demo');await q('form button[type=submit]').click();await p.locator('section .pagetitle').getByText('Invoices',{exact:true}).waitFor();};
  const shot=async n=>{if(shots) await p.screenshot({path:join(shots,`${n}-${width}-${dark?'dark':'light'}${large?'-200':''}.png`),fullPage:true});};
  if(guest){await p.goto(browserOrigin+'/explore/');await p.getByRole('link',{name:'Parent',exact:true}).click();await p.locator('.hd-avatar').waitFor();const menu=p.getByRole('button',{name:'Menu',exact:true});if(await menu.isVisible()){await menu.click();await p.locator('#portal-menu[open]').getByRole('link',{name:'Invoices',exact:true}).click();}else await p.getByRole('button',{name:'Invoices',exact:true}).click();}else {await p.goto(browserOrigin+'/parents/invoices');await login('parent');}
  const due=f.locator('[data-id="FAM-204"]'), paid=f.locator('[data-id="FAM-117"]');
  await due.waitFor(); // Shared Menu follows an actual link; wait for its destination to render.
  assert.deepEqual(await f.locator('.invoice-row').evaluateAll(es=>es.map(e=>e.dataset.id)),guest?['FAM-204','FAM-412','FAM-117']:['FAM-204','FAM-117']);await scale();assert.ok(await fit());await shot('list');
  if(width>=600){await due.focus();await p.keyboard.press('Enter');}else await due.tap();
  await f.getByRole('heading',{name:'Autumn term tuition',exact:true}).waitFor();assert.match(await q('.invoice-amount').innerText(),/£162.00\s+due now/);
  assert.equal(await q('details').evaluate(e=>e.open),width>=850);
  await scale();assert.ok(await fit());await shot('due');
  if(width<850){await q('summary').click();assert.equal(await q('details').evaluate(e=>e.open),true);await q('summary').click();}
  const ask=f.getByRole('button',{name:'Ask Finance',exact:true});assert.ok((await ask.boundingBox()).height>=44);await ask.click();
  assert.equal(await p.evaluate(()=>document.activeElement.id),'invoice-question-title');if(guest)assert.equal(await f.getByRole('button',{name:'Save message',exact:true}).count(),1);assert.equal(await q('#pnSubj').inputValue(),'Question about invoice FAM-204');
  await q('#pnBody').fill('Please could you help?');await scale();assert.ok(await fit());await shot('compose');
  await f.getByRole('button',{name:'Close',exact:true}).click();assert.equal(await p.evaluate(()=>document.activeElement.textContent),'Resume draft');
  await f.getByRole('button',{name:'Resume draft',exact:true}).click();assert.equal(await q('#pnBody').inputValue(),'Please could you help?');
  await f.getByRole('button',{name:'Close',exact:true}).click();await f.getByRole('button',{name:'Back to invoices'}).click();assert.equal(await p.evaluate(()=>document.activeElement.dataset.id),'FAM-204');
  await paid.click();await q('.invoice-amount').getByText('Paid',{exact:true}).waitFor();assert.equal(await q('.invoice-outstanding').count(),0);await scale();assert.ok(await fit());await shot('paid');
  if(guest){await f.getByRole('button',{name:'Back to invoices'}).click();await f.locator('[data-id="FAM-412"]').click();}
  else{await q('.hd-avatar').click();await p.getByRole('menuitem',{name:'Sign out',exact:true}).click();await p.goto(browserOrigin+'/parents/invoices');await login('parent2');await f.locator('[data-id="FAM-309"]').click();}
  assert.equal(await q('.invoice-amount').innerText(),'Nothing due now');assert.match((await q('.invoice-outstanding').allTextContents()).join(' '),guest?/£420.00/:/£208.00/);await scale();assert.ok(await fit());await shot('not-due');
  if(guest){
   const bookmark=browserOrigin+'/explore/parents/invoices/FAM-412';
   assert.equal(p.url(),bookmark);await p.reload();await f.getByRole('heading',{name:'Spring term tuition',exact:true}).waitFor();
   await p.goto(bookmark);await f.getByRole('heading',{name:'Spring term tuition',exact:true}).waitFor();
   await p.goto(browserOrigin+'/explore/parents/invoices/FAM-309');await f.getByRole('heading',{name:'Invoice not found',exact:true}).waitFor();
   assert.equal(await f.getByRole('button',{name:'Ask Finance',exact:true}).count(),0);
   const fresh=await b.newContext(); if (canonical) await fresh.route('**/*',intercept); const direct=await fresh.newPage();
   for (const suffix of ['', '?role=parent']) {
    assert.equal((await direct.goto(bookmark+suffix)).status(),200);
    await direct.getByRole('heading',{name:'Choose the Parent view to see invoices',exact:true}).waitFor();
    assert.deepEqual(await direct.evaluate(()=>Object.keys(localStorage)),[]);
    assert.equal(await direct.locator('.parent-invoices, [data-act="pnopen"]').count(),0);
   }
   for (const role of ['Teacher','Office']) {
    await p.goto(browserOrigin+'/explore/');await p.getByRole('link',{name:role,exact:true}).click();await p.locator('.hd-avatar').waitFor();
    const snapshot=await p.evaluate(()=>({...localStorage}));
    // Even a prior Parent session plus a query string must not override the active choice.
    await p.goto(bookmark+'?role=parent');await p.getByRole('heading',{name:'Choose the Parent view to see invoices',exact:true}).waitFor();
    assert.deepEqual(await p.evaluate(()=>({...localStorage})),snapshot);
    assert.equal(await p.locator('.parent-invoices, [data-act="pnopen"]').count(),0);
   }
   await fresh.close();
  }
  await c.close();console.log('PASS',width,dark?'dark':'light',large?'200%':'100%','due, paid, not yet due, detail disclosure, touch/keyboard, inline draft and focus return');
 } assert.deepEqual(faults,[]);
}finally{await b.close();server.close();}
