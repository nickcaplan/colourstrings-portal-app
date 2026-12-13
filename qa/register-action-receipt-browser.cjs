const { chromium } = require("playwright");
const { createServer } = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const dir = path.resolve(process.argv[2] || "deploy");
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
const server = createServer((q, r) => {
  const u = new URL(q.url, "http://localhost");
  const p = u.pathname;
  if (p === "/explore") {
    r.writeHead(302, { Location: "/explore/" }).end();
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

(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base=`http://127.0.0.1:${server.address().port}`, b=await chromium.launch();
 const dir=shots;
 try { for(const [w,s,method] of (process.env.ONLY_ZOOM?[[320,1.5,'zoom'],[320,2,'zoom']]:[[320,1,'text'],[320,1.5,'text'],[320,2,'text'],[390,2,'text'],[1280,1,'text'],[1280,2,'text'],[320,1.5,'zoom'],[320,2,'zoom']])) for(const theme of ['light','dark']) {
  const c=await b.newContext({viewport:{width:w,height:800},colorScheme:theme,hasTouch:w<500,deviceScaleFactor:1,serviceWorkers:'block'});
  await c.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===base?r.continue():r.abort());
  const p=await c.newPage(), btn=n=>p.getByRole('button',{name:n,exact:true}), errors=[];p.on('pageerror',e=>errors.push(e.message));
  const scale=async()=>{if(s!==1)await p.addStyleTag({content:method==='zoom'?`html{zoom:${s}}`:`.reglist .guest-register-actions :is(.notebtn,.chip,.opens),.reglist .guest-class-actions .notebtn,.guest-register-receipt{font-size:${14*s}px!important} .reglist .pupil .name{font-size:${15*s}px!important}`});};
  await p.goto(base+'/explore/'); await p.getByRole('link',{name:'Teacher',exact:true}).click();await btn('Open this register').click();
  // Seed browser-local state using the existing note workflow before extending the fixture.
  await p.locator('.reglist .pupil').first().getByRole('button',{name:'Note',exact:true}).click();
  await p.locator('#noteText').fill('Fictional edge fixture');
  await p.locator('[data-act=savenote]').click();
  await p.locator('.sheet[role=dialog]').waitFor({state:'hidden'});
  await p.evaluate(()=>{const k='cms-portal-guest-v1',x=JSON.parse(localStorage.getItem(k));const slots=x.slots.filter(y=>y.date==='2026-12-12'&&y.teacherId==='t-maple');x.slots.push(...slots.map((y,i)=>({...y,id:`group-local-${i}`,kind:'group',group:'Saturday ensemble'})),...Array.from({length:10},(_,i)=>({...slots[i%2],id:`edge-test-${i}`,time:i<4?'08:25 - 08:55':'11:25 - 11:55'})));localStorage.setItem(k,JSON.stringify(x));});
  await p.reload();await scale();
  const padForEdges=()=>p.addStyleTag({content:"body{padding-block:320px}"});
  await padForEdges(); // allow edge placement even for the first or last action
  const positions=()=>p.locator('.dayactions button,.allday button,.reglist button,.reglist .chip').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return [r.left+scrollX,r.top+scrollY,r.width,r.height]}));
  const receipt=p.locator('.guest-register-receipt');const live=p.locator('.sr-only[role=status]');
  const check=async (action,key,edge,i)=>{
    const control=await action.evaluate((a,edge)=>{const height=document.documentElement.clientHeight;const r=a.getBoundingClientRect();const y=edge==='top'?4:height-r.height-4;const sc=document.scrollingElement;sc.scrollTop+=(r.top-y)/Number(getComputedStyle(document.documentElement).zoom); for(let i=0;i<8;i++){const delta=a.getBoundingClientRect().top-y;if(Math.abs(delta)<1)break;sc.scrollTop+=delta;} a.focus({preventScroll:true});const n=a.getBoundingClientRect();return [n.top,height-n.bottom];},edge);
    assert.ok(Math.abs(control[edge==='top'?0:1]-4)<2,JSON.stringify({w,s,method,edge,control}));
    const before=await positions(), y=await p.evaluate(()=>scrollY);
    const suffix=`${key}-${edge}-${w}-${s}-${method}-${theme}`;
    if(w===320) await p.screenshot({path:`${dir}/before-${suffix}.png`});
    const name=await action.innerText();
    await action.press('Enter');await receipt.waitFor({state:'hidden'});await p.locator('#emailSubj').fill(`Fictional ${key} verification ${i}`);await p.locator('#emailBody').fill('Fictional verification note.');
    await p.evaluate(()=>{window.liveObserver?.disconnect();window.liveMutations=[];const live=document.querySelector('.sr-only[role=status]');const observer=new MutationObserver(()=>window.liveMutations.push(live.textContent));observer.observe(live,{childList:true});window.liveObserver=observer;});
    await btn('Save message locally').press('Enter');await receipt.waitFor();
    await p.waitForFunction(()=>window.liveMutations.includes('Message saved locally. No email sent.'));
    assert.deepEqual(await positions(),before); assert.equal(await p.evaluate(()=>scrollY),y);assert.equal(await action.innerText(),name);
    assert.ok(await action.evaluate(el=>el===document.activeElement));
    assert.equal(await receipt.getAttribute('data-edge'),edge==='top'?'bottom':'top');
    assert.ok(await receipt.evaluate(e=>{const r=document.createRange();r.selectNodeContents(e);const a=e.getBoundingClientRect(), b=document.activeElement.getBoundingClientRect();return e.innerText==='Message saved locally. No email sent.'&&(a.bottom+4<=b.top||b.bottom+4<=a.top)&&[...r.getClientRects()].every(n=>n.left>=a.left-.5&&n.right<=a.right+.5&&n.top>=0&&n.bottom<=innerHeight)&&document.documentElement.scrollWidth<=innerWidth;}));
    assert.deepEqual((await p.evaluate(()=>window.liveMutations)).filter(Boolean),['Message saved locally. No email sent.']);
    if(w===320||s===1) await p.screenshot({path:`${dir}/after-${suffix}.png`});
    if (w===320 && s===2 && method==='zoom') {
      const hit=await receipt.evaluate(e=>{
        const r=e.getBoundingClientRect();
        for(let y=r.top+3;y<r.bottom-2;y+=4) for(let x=r.left+3;x<r.right-2;x+=4) {
          const stack=document.elementsFromPoint(x,y);
          const underneath=stack.find(n=>n.closest('button,[data-act="status"]'));
          if(underneath && stack[0]===e) return {x,y,underneath:true};
        }
        return {x:r.left+r.width/2,y:r.top+r.height/2,underneath:false};
      });
      await p.touchscreen.tap(hit.x,hit.y);
      assert.ok(await receipt.isVisible());
      assert.ok(await action.evaluate(el=>el===document.activeElement));
      assert.equal(await p.locator('.sheet[role=dialog]').count(),0);
      assert.deepEqual(await positions(),before);
      if (key==='class' && edge==='top') assert.ok(hit.underneath,'Touch regression fixture should exercise a covered control');
      if (edge==='top') {
        await p.mouse.move(160,400);
        await p.mouse.wheel(0,180);
        await receipt.waitFor({state:'hidden'});
        await p.waitForFunction(y=>scrollY!==y,y);
        assert.ok(await action.evaluate(a=>a.classList.contains('local-saved')));
        assert.equal(await p.locator('.sheet[role=dialog]').count(),0);
        await p.screenshot({path:`${dir}/continued-${suffix}.png`});
      } else {
        await p.keyboard.press('Tab');
        await receipt.waitFor({state:'hidden'});
        assert.ok(!(await action.evaluate(el=>el===document.activeElement)));
      }
      assert.deepEqual((await p.evaluate(()=>window.liveMutations)).filter(Boolean),['Message saved locally. No email sent.']);
    }

  };
  const row=p.locator('.reglist .pupil').filter({hasText:'Milo Alderby'}).filter({hasText:'10:10 - 10:35'}).first(), message=row.getByRole('button',{name:'Message',exact:true});
  const head=p.locator('.gcard-head').filter({hasText:'Saturday ensemble'});await head.click();
  const group=p.locator('.gcard-body'), groupAction=group.getByRole('button',{name:'Message all',exact:true});
  for(const [i,edge] of ['top','bottom'].entries()) await check(message,'pupil',edge,i);
  const firstGroupPupil=p.locator('.reglist .pupil').filter({hasText:'Milo Alderby'}).filter({hasNot:p.locator('.ltime')}).first();
  await check(firstGroupPupil.getByRole('button',{name:'Message',exact:true}),'class-pupil','top',0);
  assert.ok(!(await groupAction.getAttribute('class')).includes('local-saved'));
  await p.reload();await scale();await padForEdges();await head.click();await receipt.waitFor({state:'hidden'});
  assert.ok(await p.locator('.guest-register-actions :is(.notebtn,.chip),.guest-class-actions .notebtn').evaluateAll(nodes=>nodes.every(n=>{const a=n.getBoundingClientRect(), r=document.createRange();r.selectNodeContents(n); return [...r.getClientRects()].every(b=>b.width===0||(b.left>=a.left-1&&b.right<=a.right+1))})));
  for(const [i,edge] of ['top','bottom'].entries()) await check(groupAction,'class',edge,i);
  await head.click();assert.ok(await groupAction.isHidden());await head.click();assert.ok((await groupAction.getAttribute('class')).includes('local-saved'));
  await p.reload();await scale();await head.click();assert.ok(await receipt.isHidden());assert.ok((await groupAction.getAttribute('class')).includes('local-saved'));assert.ok((await message.getAttribute('class')).includes('local-saved'));assert.deepEqual(errors,[]);
  console.log('PASS',w,s,method,theme,'both edges, both actions and repeats, scope and reload');await c.close();
 }} finally {await b.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
