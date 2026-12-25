const assert = require('node:assert/strict');
const {readFileSync, mkdirSync} = require('node:fs');
const {resolve, extname, sep} = require('node:path');
const {chromium} = require('playwright');
const staging='https://colourstrings-portal-staging.pages.dev';
const production='https://colourstrings-portal.pages.dev';
const contractCandidate=process.env.PORTAL_TEST_CONTRACT_CANDIDATE==='1';
const canonical=process.env.PORTAL_TEST_CONTRACT_ORIGIN||staging;
assert.ok(canonical===staging || (contractCandidate && canonical===production));
const dist=resolve(process.env.PORTAL_CANDIDATE||'deploy');
const shots=process.env.PORTAL_PROOF;
const hosted=process.env.PORTAL_ADMISSIONS_HOSTED==='1';
assert.ok(!contractCandidate || !hosted, 'The contract review has no hosted mode');
const type={'.html':'text/html','.js':'application/javascript','.json':'application/json','.css':'text/css','.jpg':'image/jpeg','.svg':'image/svg+xml'};
(async()=>{
 const browser=await chromium.launch(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN,args:['--no-sandbox']}:{});
 try{
  for(const [width,colorScheme] of [[320,'light'],[320,'dark'],[360,'light'],[390,'light'],[390,'dark'],[1280,'dark'],[1440,'light'],[1440,'dark']]){
   const height=width===320?568:width<600?650:850;
   const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<600,isMobile:width<600,colorScheme,deviceScaleFactor:1,serviceWorkers:'block', ...(width<600?{userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'}:{})});
   const bad=[],errors=[]; let runtime=false, badMarker=false;
   await ctx.route('**/*',r=>{
    const req=r.request(),url=new URL(req.url());
    if(hosted){if(url.origin===canonical&&req.method()==='GET')return r.continue();bad.push(req.method());return r.abort();}
    if(![staging,production,'https://staging.colourstrings-portal.pages.dev'].includes(url.origin)||req.method()!=='GET'){bad.push(req.method());return r.abort();}
    if(url.pathname==='/portal-runtime.json'&&runtime) return r.fulfill({contentType:'application/json',body:'{}'});
    if(url.pathname==='/explore/guest-config.json'&&badMarker) return r.fulfill({contentType:'application/json',body:'{"data":"school"}'});
    const f=resolve(dist,'.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));
    if(!f.startsWith(dist+sep))return r.abort();
    let body; try{body=readFileSync(f);}catch{return r.fulfill({status:404});}
    return r.fulfill({body,headers:{'content-type':type[extname(f)]||'application/octet-stream','Content-Security-Policy':"default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src 'none'; form-action 'none'; object-src 'none'; base-uri 'self'"}});
   });
   const page=await ctx.newPage();page.setDefaultTimeout(5000);page.on('pageerror',err=>errors.push(err.message));
   const verifyLayout=async()=>assert.deepEqual(await page.evaluate(()=>[document.documentElement.scrollWidth<=innerWidth,[...document.querySelectorAll('.ad-shell :is(button,.notebtn)')].filter(x=>x.getClientRects().length&&x.getBoundingClientRect().height<44).length]),[true,0]);
   const save=async label=>{if(shots){mkdirSync(shots,{recursive:true});await page.screenshot({path:resolve(shots,`admissions-${label}-${width}-${colorScheme}.png`)});}};
   const button=(name)=>page.getByRole('button',{name,exact:true});
   const heading=(name)=>page.getByRole('heading',{name,exact:true});
   const actor=(name)=>page.getByRole('radio',{name,exact:true});
   const compact = width < 600;
   const picker=page.locator('.ad-stage-picker');
   const trigger=picker.locator('summary');
   const choose=async stage=>{
    if(compact) await trigger.click();
    await button(stage).click();
   };
   const stageCases=[['New enquiries','1 application'],['Waiting list','2 applications'],['Trials','1 application'],['Offers & terms','2 applications'],['Handoff','0 applications'],['Closed','0 applications'],['All stages','6 applications']];
   const checkAllStages=async()=>{
    const size=()=>trigger.evaluate(e=>{const r=e.getBoundingClientRect();return [r.x+scrollX,r.y+scrollY,r.width,r.height];});
    const initial=await size();
    const boardTop=await page.locator('.ad-board').evaluate(e=>e.getBoundingClientRect().top);
    await trigger.tap();
    assert.equal(await picker.evaluate(e=>e.open),true);
    assert.equal(await page.locator('.ad-board').evaluate(e=>e.getBoundingClientRect().top),boardTop,'The options overlay must not push the board');
    const ax=await picker.ariaSnapshot();
    assert.match(ax,/Stage: All stages/);assert.match(ax,/Filter by stage/);assert.match(ax,/button "All stages" \[pressed\]/);
    for(const [i,[label,count]] of stageCases.entries()){
     if(i>0)await trigger.tap();
     await button(label).tap();
     assert.match(await trigger.innerText(),new RegExp(`^Stage: ${label}`));
     assert.equal(await page.locator('.ad-count').innerText(),count);
     assert.equal(await page.locator('#app + [role=status]').innerText(),count);
     assert.deepEqual(await size(),initial,`Stage trigger shifted on ${label}`);
     assert.equal(await trigger.evaluate(el=>el===document.activeElement),true);
    }
   };
   const checkContrast=async locator=>{
    const ratio=await locator.evaluate(e=>{
     const {color,backgroundColor}=getComputedStyle(e);
     const lum=value=>value.match(/[\d.]+/g).slice(0,3).map(Number).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0);
     const l=[lum(color),lum(backgroundColor)].sort((a,b)=>b-a);
     return (l[0]+.05)/(l[1]+.05);
    });
    assert.ok(ratio>=4.5,`Stage trigger contrast ${ratio.toFixed(2)}:1 is too low`);
   };
   const touchScroll=async()=>{
    const overlay=picker.getByRole('group');
    const box=await overlay.boundingBox();
    const x=Math.round(box.x+box.width/2), low=Math.min(Math.round(box.y+box.height-12),height-16), high=Math.round(box.y+14);
    assert.ok(low-high>=70,'The visible overlay allows a real swipe');
    const cdp=await ctx.newCDPSession(page);
    try{
     await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:low}]});
     for(let i=1;i<=8;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:Math.round(low-(low-high)*i/8)}]});await page.waitForTimeout(16);}
     await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
     await page.waitForFunction(()=>document.querySelector('.ad-stage-options').scrollTop>5);
     assert.equal(await picker.evaluate(e=>e.open),true);
    }finally{await cdp.detach();}
   };
   const checkCompact=async()=>{
    if(!compact)return;
    assert.equal(await picker.isVisible(),true);
    assert.equal(await page.locator('.ad-filter').isVisible(),false);
    assert.ok(await heading('Merrin Marshlark').evaluate(el=>el.getBoundingClientRect().top<=315),'First application must start within 315px on a phone');
    await checkContrast(trigger);
    await trigger.tap();await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    await checkContrast(trigger);await save('filter');await page.keyboard.press('Escape');
    await trigger.focus();await page.keyboard.press('Enter');await checkContrast(trigger);
    assert.ok(await trigger.evaluate(e=>e.matches(':focus-visible')));await save('filter-keyboard');await page.keyboard.press('Escape');
    await checkAllStages();
    if(width!==320&&width!==390)return;
    const big=await page.addStyleTag({content:'html {font-size:200%!important} .ad-queue :is(summary,a,button,p){font-size:1rem!important}'});
    await verifyLayout();await save('board-large-text');
    await checkAllStages();
    assert.ok(await page.locator('.ad-board .ad-card').first().evaluate(el=>el.getBoundingClientRect().top<innerHeight),'First application card must start within the short enlarged-text viewport');
    assert.ok(await page.locator('.ad-board [data-card]').evaluateAll(cards=>cards.every(card=>{
     const summary=card.querySelector('.ad-card-summary').getBoundingClientRect();
     const date=card.querySelector('.ad-received-phone');
     const move=card.querySelector('.ad-move').getBoundingClientRect();
     return date.checkVisibility()&&date.getBoundingClientRect().width<=summary.width&&move.height>=44&&(innerWidth>320||move.top>=summary.bottom);
    })), 'The enlarged date must fit and Move must reflow below the summary at 320px');
    await trigger.focus();await page.keyboard.press('Enter');
    assert.equal(await picker.evaluate(e=>e.open),true);
    assert.equal(await picker.getByRole('button').count(),7);
    await verifyLayout();await save('filter-large-text');
    if(width===320){
     await touchScroll();
     await trigger.focus();
     for(let i=0;i<7;i++)await page.keyboard.press('Tab');
     const closed=button('Closed');
     assert.ok(await closed.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')&&getComputedStyle(el).outlineStyle==='solid'));
     await save('filter-closed-keyboard-large-text');
    }
    await page.keyboard.press('Escape');
    assert.equal(await picker.evaluate(e=>e.open),false);
    assert.equal(await trigger.evaluate(el=>el===document.activeElement),true);
    await big.evaluate(el=>el.remove());
   };
   const action=async name=>{await button(name).click();await page.getByRole('dialog').locator('[data-confirm]').click();};
   await page.goto(canonical+'/explore/');
   await page.getByRole('link',{name:'Admissions',exact:true}).click();await heading('Admissions').waitFor();
   assert.equal(await page.locator('.ad-lane').count(),6);
   assert.equal(await page.locator('.ad-lane').evaluateAll(x=>new Set(x.map(e=>e.getBoundingClientRect().top)).size),width>=1280?1:6);
   await verifyLayout();await save('board');
   const admissionsHeader=await page.locator('#ad-top').evaluate(el=>{
    const menu=el.querySelector('[data-shared-menu]').getBoundingClientRect();
    const glyph=el.querySelector('[data-shared-menu] svg').getBoundingClientRect();
    const home=el.querySelector('.hd-logo').getBoundingClientRect();
    const board=document.querySelector('.ad-queue').getBoundingClientRect();
    return {leftAligned:Math.min(Math.abs(menu.x-board.x),Math.abs(glyph.x-board.x))<=4,menuBeforeHome:menu.right<=home.x,
     sameRow:menu.top<home.bottom&&home.top<menu.bottom,menuTarget:menu.width>=44&&menu.height>=44};
   });
   assert.deepEqual(admissionsHeader,{leftAligned:true,menuBeforeHome:true,sameRow:true,menuTarget:true},
    'Admissions Menu and board share the left rail, with branded Home beside Menu');
   const cardLink=page.locator('[data-card=ADM-101] [data-open]');
   if(compact){
    const firstCard=page.locator('[data-card=ADM-101]');
    const density=await page.evaluate(()=>{
     const cards=[...document.querySelectorAll('[data-card]')];
     return {
      complete:cards.filter(c=>{const {top,bottom}=c.getBoundingClientRect();return top>=0&&bottom<=innerHeight;}).length,
      stages:cards.flatMap(c=>{const stage=c.querySelector('.ad-stage');return stage.checkVisibility()?[stage.textContent]:[];}),
      summaries:cards.every(c=>{
       const date=c.querySelector('time');
       return !c.querySelector('.ad-card-ref').checkVisibility()&&date.querySelector('.ad-received-phone').checkVisibility()&&/^\d{1,2}(st|nd|rd|th) [A-Za-z]+(?: \d{4})?$/.test(date.querySelector('.ad-received-phone').textContent)&&date.querySelector('.sr-only').textContent.startsWith('Received ');
      }),
      controls:cards.every(c=>{const a=c.querySelector('.ad-card-summary').getBoundingClientRect();const b=c.querySelector('.ad-move').getBoundingClientRect();return b.x>=a.right&&b.width>=44&&b.height>=44;}),
     };
    });
    assert.ok(density.complete>=4,`${density.complete} full application cards visible at ${width}×${height}`);
    assert.deepEqual(density.stages,['Trial invited','Offer made','Terms received']);
    assert.ok(density.summaries&&density.controls,'Keep the received date and a 44px Move control beside every card summary');
    if(width===390&&colorScheme==='light'){
     const originalTime=await page.evaluate(()=>Date.now());
     for(const [instant,visibleDate] of [['2026-12-31T23:59:59Z','2nd Dec'],['2027-01-01T00:00:00Z','2nd Dec 2026']]){
      await page.clock.setFixedTime(new Date(instant));await page.reload();
      await firstCard.locator('.ad-received-phone').waitFor();
      assert.equal(await firstCard.locator('.ad-received-phone').innerText(),visibleDate);
      assert.match(await firstCard.ariaSnapshot(),/Received 2nd December 2026/);
      assert.equal(await firstCard.locator('time').getAttribute('datetime'),'2026-12-02');
     }
     await page.clock.setFixedTime(new Date(originalTime));await page.reload();
     await page.locator('[data-card=ADM-102] [data-open]').click();await button('Edit details').click();
     await page.getByLabel('First name',{exact:true}).fill('Lumi');
     await page.getByLabel('Family name',{exact:true}).fill('Marshlark');
     await page.locator('#ad-edit select[name=ageBand]').selectOption('4–5 years');
     await page.locator('#ad-edit button[type=submit]').click();
     await page.getByRole('link',{name:'Back to applications',exact:true}).click();
     for(const id of ['ADM-102','ADM-106']){
      const card=page.locator(`[data-lane=waiting] [data-card=${id}]`);
      assert.ok(await card.locator('.ad-card-ref').isVisible());
      assert.match(await card.locator('.ad-card-ref').innerText(),new RegExp(id));
      assert.ok(await card.getByRole('link',{name:`Open application for Lumi Marshlark, ${id}`,exact:true}).isVisible());
     }
     assert.equal(await firstCard.locator('.ad-card-ref').isVisible(),false);
     await save('board-duplicate-references');
     await page.evaluate(()=>sessionStorage.removeItem('colourstrings-admissions-example-details-v1'));
     await page.reload();await firstCard.waitFor();
    }
    const meta=await firstCard.locator('.ad-card-meta').boundingBox();
    await page.touchscreen.tap(meta.x+meta.width/2,meta.y+meta.height/2);
   }else{await cardLink.focus();await page.keyboard.press('Enter');}
   await heading('Merrin Marshlark').waitFor();
   await page.getByText('Received 2nd December 2026',{exact:true}).waitFor();
   await heading('Application ADM-101').waitFor();
   const siblingRow=page.locator('.ad-linked-family > div').filter({has:page.getByRole('link',{name:'Lumi Marshlark',exact:true})});
   assert.equal(await siblingRow.locator('.ad-stage').innerText(),'Waiting list');
   await save('sibling-status');
   const backArrow=page.getByRole('link',{name:'Back to applications',exact:true});
   assert.equal(await backArrow.locator('[aria-hidden=true]').innerText(),'←');
   assert.equal(await backArrow.getAttribute('href'),'/explore/admissions/');
   await backArrow.click();await heading('Admissions').waitFor();
   await checkCompact();
   const moveMerrin=button('Move Merrin');
   await cardLink.focus();await page.keyboard.press('Tab');
   assert.ok(await moveMerrin.evaluate(e=>e===document.activeElement && e.matches(':focus-visible')));
   if(compact) assert.notEqual(await moveMerrin.evaluate(e=>getComputedStyle(e).outlineStyle),'none');
   await page.keyboard.press('Enter');
   const moveDialog=page.getByRole('dialog',{name:'Move Merrin'});await moveDialog.waitFor();
   assert.equal(await moveDialog.getByRole('button',{name:/Finance|Enrol/}).count(),0);
   await verifyLayout();await save('board-move');
   await moveDialog.getByRole('button',{name:/Send trial invitation email/}).click();
   await heading('Review email').waitFor();
   assert.match(await page.locator('.ad-message-meta').innerText(),/rowena.marshlark@example.test/);
   await page.keyboard.press('Escape');assert.equal(await moveMerrin.evaluate(el=>el===document.activeElement),true);
   await moveMerrin.click();await moveDialog.getByRole('button',{name:/Move to waiting list/}).click();
   const waitDialog=page.getByRole('dialog',{name:'Move to waiting list'});
   await waitDialog.waitFor();assert.match(await waitDialog.innerText(),/New enquiry[\s\S]+Waiting list[\s\S]+Acting as/);
   assert.doesNotMatch(await waitDialog.innerText(),/example staff|No email for this action|Staging|Activity stays in this tab/i);
   assert.equal(await page.locator('.ad-staging-note').count(),1);
   await verifyLayout();await save('waitlist-review');await waitDialog.getByRole('button',{name:'Cancel',exact:true}).click();
   assert.equal(await page.locator('[data-lane=new] [data-card=ADM-101]').count(),1);
   if(width>=1280){
     const card=page.locator('[data-card=ADM-101]');
     const closedLane=page.locator('[data-lane=closed]');
     const cardName=card.locator('[data-open]');
     const moveBox=await card.getByRole('button',{name:/^Move/}).boundingBox();
     const blockedStart={x:moveBox.x+moveBox.width/2,y:moveBox.y+moveBox.height/2};
     await page.mouse.move(blockedStart.x,blockedStart.y); await page.mouse.down();
     await page.mouse.move(blockedStart.x+100,blockedStart.y,{steps:10});
     assert.equal(await page.locator('[data-dragging],[data-drop-ready]').count(),0,'Move button must not start the card drag');
     await page.mouse.up(); assert.equal(await page.getByRole('dialog').count(),0);
     const source=await cardName.boundingBox(), closedBox=await closedLane.boundingBox();
     const dropPoint={x:closedBox.x+closedBox.width/2,y:closedBox.y+120};
     assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-lane]')?.getAttribute('data-lane'),dropPoint),'closed','Empty Closed lane body must accept the drop, not only its heading');
     const waitingLane=page.locator('[data-lane=waiting]');
     const headingPoint=async lane=>{
       const b=await lane.locator('h2').boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2};
     };
     const laneStyle=lane=>lane.evaluate(el=>{const s=getComputedStyle(el);return [s.backgroundColor,s.outlineStyle,parseFloat(s.outlineWidth)];});
     const initialClosedStyle=await laneStyle(closedLane);
     const activeLane=page.locator('[data-drop-hover]');
     const beginDrag=async()=>{
       await page.mouse.move(source.x+source.width/2,source.y+source.height/2);await page.mouse.down();
     };
     const hoverPoint=async({x,y})=>{
       await page.mouse.move(x,y,{steps:18});await page.mouse.move(x+2,y);
     };
     await beginDrag();await hoverPoint(dropPoint);
     assert.equal(await activeLane.count(),1);
     assert.equal(await activeLane.getAttribute('data-lane'),'closed');
     const active=await laneStyle(closedLane),ready=await laneStyle(waitingLane);
     assert.notEqual(active[0],initialClosedStyle[0],'The full column background must change');
     assert.notEqual(active[0],ready[0],'Only the hovered column gets the active background');
     assert.equal(active[1],'solid');assert.equal(ready[1],'dashed');assert.ok(active[2]>ready[2]);
     assert.deepEqual(await closedLane.boundingBox(),closedBox,'Hover paint does not move or resize the drop target');
     await save('drag-active-closed');
     await hoverPoint(await headingPoint(closedLane));assert.equal(await activeLane.getAttribute('data-lane'),'closed');
     await hoverPoint(await headingPoint(waitingLane));assert.equal(await activeLane.getAttribute('data-lane'),'waiting');
     assert.deepEqual(await laneStyle(closedLane),ready);
     await hoverPoint(await headingPoint(page.locator('[data-lane=handoff]')));
     assert.equal(await activeLane.count(),0,'Forbidden lanes do not show an active target');
     await hoverPoint(dropPoint);assert.equal(await activeLane.getAttribute('data-lane'),'closed');
     await hoverPoint({x:2,y:2});assert.equal(await activeLane.count(),0,'Moving off the board clears the active target');
     await page.mouse.up();
     assert.equal(await page.locator('[data-dragging],[data-drop-ready],[data-drop-hover]').count(),0);
     assert.deepEqual(await laneStyle(closedLane),initialClosedStyle);
     assert.equal(await page.getByRole('dialog').count(),0);
     await beginDrag();await hoverPoint(dropPoint);await page.mouse.up();
     assert.equal(await activeLane.count(),0,'A drop clears the active hover before review');
     const closeOptions=page.getByRole('dialog',{name:'Move Merrin'});
     await closeOptions.waitFor();
     await closeOptions.locator('[data-action=close]').click();
     const closeReview=page.getByRole('dialog',{name:'Close application'});
     await closeReview.waitFor();
     await closeReview.locator('[data-confirm]').click();
     assert.equal(await closeReview.locator('#ad-reason').getAttribute('aria-invalid'),'true');
     assert.equal(await page.locator('[data-lane=new] [data-card=ADM-101]').count(),1,'The drop and failed confirmation change nothing');
     await closeReview.locator('#ad-reason').fill('Closed in the fictional browser test.');
     await closeReview.locator('[data-confirm]').click();
     await closedLane.locator('[data-card=ADM-101][data-stage-updated]').waitFor();
     await page.reload(); await closedLane.locator('[data-card=ADM-101]').waitFor();
     await page.evaluate(()=>sessionStorage.removeItem('colourstrings-admissions-tab-activity-v1'));
     await page.reload(); await cardName.waitFor();
     const handoffLane=page.locator('[data-lane=handoff]');
     const handoffBox=await handoffLane.boundingBox();
     assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-lane]')?.getAttribute('data-lane'),{x:handoffBox.x+handoffBox.width/2,y:handoffBox.y+120}),'handoff');
     await page.locator('[data-card=ADM-105] [data-open]').dragTo(handoffLane,{targetPosition:{x:handoffBox.width/2,y:120}});
     const reviewHandoff=page.getByRole('dialog',{name:'Record Finance handoff'});
     await reviewHandoff.waitFor();
     await reviewHandoff.getByRole('button',{name:'Cancel',exact:true}).click();
     assert.equal(await page.locator('[data-lane=offer] [data-card=ADM-105]').count(),1);
     const boardTop=()=>page.locator('.ad-board').evaluate(e=>e.getBoundingClientRect().top+scrollY);
     const y=await boardTop();
     await card.dragTo(page.locator('[data-lane=handoff]'));
     assert.equal(await page.getByRole('dialog').count(),0,'Dragging to a forbidden lane cannot bypass stages');
     await card.dragTo(page.locator('[data-lane=trial]'));
     await heading('Review email').waitFor();
     assert.equal(await page.locator('[data-lane=new] [data-card=ADM-101]').count(),1,'Drag invites review, never commits');
     await page.getByRole('button',{name:'Cancel',exact:true}).click();
     assert.ok(await card.locator('[data-open]').evaluate(el=>el===document.activeElement));
     const untouched=page.locator('[data-card=ADM-103]');
     const untouchedX=await untouched.evaluate(e=>e.getBoundingClientRect().x);
     await card.dragTo(page.locator('[data-lane=waiting]'));
     await page.getByRole('dialog',{name:'Move to waiting list'}).getByRole('button',{name:'Cancel',exact:true}).click();
     assert.equal(await boardTop(),y);
     assert.equal(await untouched.evaluate(e=>e.getBoundingClientRect().x),untouchedX);
     await card.dragTo(page.locator('[data-lane=waiting]'));
     const move=page.getByRole('dialog',{name:'Move to waiting list'});
     await move.getByRole('button',{name:'Move to waiting list',exact:true}).click();
     await page.locator('[data-lane=waiting] [data-card=ADM-101][data-stage-updated]').waitFor();
     assert.equal(await boardTop(),y,'Confirming moves the card but does not shift the board down');
     assert.match(await page.locator('#app + [role=status]').innerText(),/Moved to waiting list/);
     await page.evaluate(()=>sessionStorage.removeItem('colourstrings-admissions-tab-activity-v1'));
     await page.reload();await heading('Admissions').waitFor();
   }

   const avatar=button('Switch view'), menu=page.getByRole('menu',{name:'Portal view menu'});
   const item=name=>menu.getByRole('menuitem',{name,exact:true});
   const focused=locator=>locator.evaluate(el=>el===document.activeElement);
   assert.ok((await avatar.boundingBox()).height>=44);
   assert.equal(await button('Notifications').count(),0);assert.equal(await button('Messages').count(),0);
   assert.equal(await page.getByRole('link',{name:'Admissions guide',exact:true}).count(),0);
   await avatar.focus();await page.keyboard.press('Enter');await item('Profile').waitFor();
   assert.equal(await focused(item('Profile')),true);
   assert.ok((await item('Profile').boundingBox()).height>=44);
   assert.equal(await menu.getByText(/@|Sign out|Password/).count(),0);
   if(!compact){
     assert.equal(await menu.getByRole('menuitem',{name:/Switch to .* mode/}).count(),0);
     assert.equal(await button(colorScheme==='dark'?'Switch to light mode':'Switch to dark mode').isVisible(),true);
   }
   if(compact){
     const themeName=colorScheme==='dark'?'Switch to light mode':'Switch to dark mode';
     const original=await page.locator('html').getAttribute('data-theme');
     const theme=item(themeName);assert.equal(await theme.isVisible(),true);
     await theme.click();assert.equal(await focused(menu.getByRole('menuitem',{name:/Switch to .* mode/})),true);assert.notEqual(await page.locator('html').getAttribute('data-theme'),original);
     await menu.getByRole('menuitem',{name:/Switch to .* mode/}).click();assert.equal(await page.locator('html').getAttribute('data-theme'),original);
   }
   await save('header-menu');await item('Profile').click();await menu.getByText('Role: Admissions',{exact:true}).waitFor();
   assert.equal(await menu.getByRole('textbox').count(),0);await save('header-profile');
   await item('Back').click();assert.equal(await focused(item('Profile')),true);
   await item('Switch view').click();await item('Admissions').waitFor();
   assert.deepEqual(await menu.locator('a[role=menuitem]').allTextContents(),['Teacher','Office','Finance','Parent','Admissions']);
   assert.equal(await item('Admissions').getAttribute('aria-current'),'page');
   assert.deepEqual(await Promise.all(['Teacher','Office','Finance','Parent','Admissions'].map(name=>item(name).getAttribute('href'))),['/explore/staff/?role=teacher','/explore/staff/?role=office','/explore/finance/?role=finance','/explore/parents/?role=parent','/explore/admissions/']);
   await save('header-switch');await page.keyboard.press('Escape');assert.equal(await menu.count(),0);assert.equal(await focused(avatar),true);
   if(compact){
     await avatar.tap();await page.touchscreen.tap(8,height-8);assert.equal(await menu.count(),0);assert.equal(await focused(avatar),true);
     if(width===320){
       const big=await page.addStyleTag({content:'#ad-top .hd-menu :is(button,a){font-size:200%}'});
       await page.setViewportSize({width,height:480});await avatar.tap();await item('Switch view').tap();
       assert.ok(await menu.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
       await item('Admissions').focus();assert.equal(await focused(item('Admissions')),true);await save('header-switch-large-text');
       await page.keyboard.press('Escape');await big.evaluate(el=>el.remove());await page.setViewportSize({width,height});
     }
   }
   if(width===390&&canonical===staging){
     await avatar.click();await item('Switch view').click();await item('Office').click();
     await button('Switch view').click();await item('Switch view').click();await item('Admissions').click();await heading('Admissions').waitFor();
   }
   await avatar.click();await item('User guide').click();await heading('Admissions guide').waitFor();
   await heading('Profile, guide and switch view').waitFor();
   assert.equal(await avatar.isVisible(),true);await save('guide');
   await page.getByText(/Saved edits stay in this tab after a refresh/).waitFor();
   await page.getByRole('link',{name:'Back to Admissions'}).click();await heading('Admissions').waitFor();
   const existingLocalKeys=await page.evaluate(()=>Object.keys(localStorage).sort());
   if(compact){
    assert.match(await trigger.innerText(),/All stages/);await trigger.focus();
    await page.keyboard.press('Enter');await page.keyboard.press('Tab');
    assert.equal(await button('All stages').evaluate(el=>el===document.activeElement),true);
    await page.keyboard.press('Tab');await page.keyboard.press('Enter');
    assert.match(await trigger.innerText(),/New enquiries/);
    assert.equal(await trigger.evaluate(el=>el===document.activeElement),true);
    await trigger.click();
   }else{
    await heading('Filter by stage').waitFor();
    assert.equal(await button('All stages').getAttribute('aria-pressed'),'true');
    await choose('New enquiries');
   }
   assert.equal(await button('New enquiries').getAttribute('aria-pressed'),'true');
   assert.equal(await button('All stages').getAttribute('aria-pressed'),'false');assert.equal(await page.locator('.ad-lane .ad-card').count(),1);
   if(width>=600) await button('New enquiries').hover();
   const palette=await button('New enquiries').evaluate(e=>{
    const css=getComputedStyle(e),theme=getComputedStyle(document.documentElement);
    const rgb=value=>(value.match(/[0-9.]+/g)||[]).slice(0,3).map(Number);
    const lum=value=>rgb(value).map(n=>n/255).map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0);
    const ref=document.createElement('span');ref.style.color=theme.getPropertyValue('--ink');document.body.append(ref);
    const expected=getComputedStyle(ref).color;ref.remove();
    const levels=[lum(css.color),lum(css.backgroundColor)].sort((a,b)=>b-a);
    return {bg:css.backgroundColor,expected,contrast:(levels[0]+.05)/(levels[1]+.05)};
   });
   assert.equal(palette.bg,palette.expected,`Selected ${width}px ${colorScheme} filter must retain its fill while pointed at`);
   assert.ok(palette.contrast>=4.5,`Selected filter text contrast must meet 4.5:1, got ${palette.contrast}`);
   await verifyLayout();await save('selected-filter');
   if(compact) await page.keyboard.press('Escape');
   if(width===390||width===1440){
     const assumptions=page.getByText('Rollout assumptions',{exact:true});await assumptions.click();
     await page.getByText(/working assumptions, not school policy/).waitFor();
     await page.getByText(/does not change access or permissions/).waitFor();await save('rollout-assumptions');
     await assumptions.click();
   }
   await page.locator('[data-card=ADM-101] [data-open]').click();
   await button('Edit details').click();
   const saveDetails=()=>page.locator('#ad-edit button[type=submit]');
   assert.equal(await page.locator('.ad-workflow').locator('[data-action]').count(),0);
   assert.equal(await page.locator('#ad-edit').locator('.ad-workflow').count(),0);
   assert.equal(await page.locator('.ad-editor-shell ul').count(),0,'Family picker uses no bullets');
   if(width>=1280){
     const firstView=await page.locator('#ad-edit').evaluate(form=>Array.from(form.querySelectorAll('.ad-edit-fields input,.ad-edit-fields .dd-trigger'), e=>e.getBoundingClientRect().bottom));
     assert.equal(firstView.length,13);assert.ok(firstView.every(bottom=>bottom<=720),'All 13 fields visible at 720px high');
     assert.ok((await saveDetails().boundingBox()).y+44<=800,'Save visible at 800px high');
   }
   await save('editor-landing');
   if(width===390||width>=1280){
     const row=page.getByRole('region',{name:'Family applications'}), merrin=row.getByRole('button',{name:/Merrin Marshlark/}), lumi=row.getByRole('button',{name:/Lumi Marshlark/});
     const contact=page.getByLabel('Contact first name',{exact:true});
     const goLumi=async()=>{await lumi.focus();await lumi.press('Enter');await heading('Lumi Marshlark').waitFor();assert.equal(await focused(lumi),true);};
     const familyRects=()=>row.getByRole('button').evaluateAll(buttons=>buttons.map(b=>{const r=b.getBoundingClientRect();return [r.x,r.y+scrollY,r.width,r.height];}));
     const originalRows=await familyRects();
     await contact.fill('Merrin draft');
     await page.goBack();await heading('Admissions').waitFor();await page.locator('[data-card=ADM-101] [data-open]').click();await button('Resume editing').click();
     assert.equal(await contact.inputValue(),'Merrin draft','Native Back preserves the draft');
     await goLumi();
     await merrin.getByText('Draft',{exact:true}).waitFor();
     if(width>=1280)assert.deepEqual(await familyRects(),originalRows,'Draft badge does not resize or shift desktop family rows');
     assert.equal(await contact.inputValue(),'');assert.match(await saveDetails().innerText(),/Save Lumi/);
     await save('editor-sibling');
     assert.equal(await page.evaluate(()=>!window.dispatchEvent(new Event('beforeunload',{cancelable:true}))),true,'Inactive sibling draft guards document exit');
     const classTrigger=page.getByRole('button',{name:/^Class group: Kindergarten group 4$/});
     await classTrigger.focus();await classTrigger.press('ArrowDown');
     const dropdown=page.getByRole('dialog',{name:'Class group'});await dropdown.waitFor();
     await dropdown.getByRole('option',{name:/Kindergarten group 4/}).waitFor();await save('editor-dropdown');
     await page.keyboard.press('Escape');assert.equal(await focused(classTrigger),true);
     if(width===390&&colorScheme==='dark'){
       await page.setViewportSize({width:320,height:568});
       await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
       assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Sibling edit reflows with 200% text');
       const flowFooter=()=>page.locator('.ad-editor-footer').evaluate(footer=>{
         const field=footer.closest('form').querySelector('input[name=child]');
         return getComputedStyle(footer).position==='static'&&footer.getBoundingClientRect().top>=field.getBoundingClientRect().bottom;
       });
       assert.equal(await flowFooter(),true,'Large-text actions are after the fields, not over the family picker');
       assert.equal(await page.locator('.ad-family-rows').evaluate(rows=>getComputedStyle(rows).gridTemplateColumns.trim().split(' ').length),1,'Large text stacks family rows without squeezing their labels');
       await row.scrollIntoViewIfNeeded();await save('editor-enlarged');
       await merrin.click();
       assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Original edit reflows with 200% text');
       assert.equal(await flowFooter(),true,'In-flow footer also applies when returning to the original child');
       await saveDetails().scrollIntoViewIfNeeded();assert.ok(await saveDetails().isVisible());
       await page.evaluate(()=>{document.documentElement.style.fontSize='';});await page.setViewportSize({width,height});await goLumi();
     }
     await contact.fill('Lumi draft');await merrin.click();assert.equal(await contact.inputValue(),'Merrin draft');
     await lumi.getByText('Draft',{exact:true}).waitFor();await goLumi();assert.equal(await contact.inputValue(),'Lumi draft');
     await button('Cancel edit').click();await heading('Lumi Marshlark').waitFor();
     await page.locator('.ad-linked-family > div').filter({hasText:'Merrin Marshlark'}).getByRole('link',{name:'Open application',exact:true}).click();await button('Resume editing').click();
     assert.equal(await contact.inputValue(),'Merrin draft');
     await goLumi();assert.equal(await contact.inputValue(),'');await saveDetails().click();
     await page.locator('.ad-linked-family > div').filter({hasText:'Merrin Marshlark'}).getByRole('link',{name:'Open application',exact:true}).click();await button('Resume editing').click();
     assert.equal(await contact.inputValue(),'Merrin draft','Saving Lumi does not clear Merrin’s draft');
     await contact.fill('Rowena');
   }
   assert.equal(await page.getByText('Do not enter real applicant details.',{exact:true}).count(),0);
   assert.equal(await page.locator('.ad-staging-note').count(),1);
   assert.equal(await page.locator('.ad-editor-footer .ad-staging-note').count(),0);
   if(width===390||width===1440){
     await page.getByText('Youngest-group check',{exact:true}).click();
     const result=page.locator('#ad-placement-result'), dob=page.getByLabel('Date of birth (DD/MM/YYYY)',{exact:true});
     const age=page.locator('#ad-edit select[name=ageBand]'), placement=page.locator('#ad-edit select[name=placement]');
     const original=[await age.inputValue(),await placement.inputValue()];
     await dob.fill('31/08/2025');await result.getByText(/Fits the assumed youngest-group criteria/).waitFor();await result.scrollIntoViewIfNeeded();await save('youngest-group-check');
     await dob.fill('01/09/2025');await result.getByText(/Does not fit these assumed/).waitFor();
     assert.deepEqual([await age.inputValue(),await placement.inputValue()],original);
     await dob.fill('12/02/2024');await page.getByText('Youngest-group check',{exact:true}).click();
   }
   await page.getByLabel('First name',{exact:true}).fill('  ');await saveDetails().click();
   await page.getByRole('alert').filter({hasText:'Enter both names'}).waitFor();
   await page.getByLabel('First name',{exact:true}).fill('Merrinella');
   await page.getByLabel('Family name',{exact:true}).fill('Cinderfern');
   const form=page.locator('#ad-edit');
   const details=[['Date of birth (DD/MM/YYYY)','05/04/2024'],['Contact first name','Carys'],['Contact family name','Cinderfern'],['Email','carys.cinderfern@example.com'],['Phone','07700 900765'],['Second email (optional)','cinderfern@example.com'],['Postcode','KT1 1AA']];
   assert.equal(await form.getByRole('group',{name:'Child',exact:true}).count(),1);
   assert.equal(await form.getByRole('group',{name:'Parent or carer',exact:true}).count(),1);
   assert.equal(await form.getByRole('group',{name:'Placement',exact:true}).count(),1);
   assert.equal(await form.getByLabel(/Received|Status|Gender|Priority/).count(),0);
   for(const [label,value] of details)await form.getByLabel(label,{exact:true}).fill(value);
   await form.locator('select[name=experience]').selectOption('yes');
   await form.locator('select[name=weekdays]').selectOption('no');
   await form.getByLabel('Date of birth (DD/MM/YYYY)',{exact:true}).fill('01/12/2099');await saveDetails().click();
   await form.getByRole('alert').filter({hasText:'Enter a valid date of birth in the past.'}).waitFor();
   const birthField=form.getByLabel('Date of birth (DD/MM/YYYY)',{exact:true});
   assert.equal(await birthField.getAttribute('aria-invalid'),'true');assert.equal(await focused(birthField),true);
   assert.equal(await birthField.getAttribute('aria-describedby'),'ad-edit-error');
   await page.getByText('Save or cancel this edit to use next actions.',{exact:true}).waitFor();
   assert.equal(await button('Send trial invitation email').count(),0);
   assert.equal(await page.getByRole('link',{name:'Lumi Marshlark',exact:true}).count(),0);
   await birthField.fill(details[0][1]);assert.equal(await birthField.getAttribute('aria-invalid'),null);
   const siblingEditor=page.getByText('Edit sibling links',{exact:true});
   await siblingEditor.click();
   const candidates=form.getByRole('group',{name:'Sibling applications',exact:true});
   assert.equal(await candidates.getByRole('checkbox').count(),5);
   assert.equal(await candidates.getByRole('checkbox',{name:/Merrin/}).count(),0);
   const hollin=candidates.getByRole('checkbox',{name:/Hollin Copperfern ADM-102/});
   const lumi=candidates.getByRole('checkbox',{name:/Lumi Marshlark ADM-106/});
   assert.equal(await lumi.isChecked(),true);
   await hollin.check();
   if(width===390||width===1440){
     const blocksUnload=()=>page.evaluate(()=>!window.dispatchEvent(new Event('beforeunload',{cancelable:true})));
     assert.equal(await blocksUnload(),true,'Dirty editor guards document exit');
     if(width===390&&colorScheme==='light'){
       let promptType='';
       page.once('dialog',async dialog=>{promptType=dialog.type();await dialog.dismiss();});
       await page.reload({timeout:3500}).catch(()=>{});
       assert.equal(promptType,'beforeunload','Chromium presents the native dirty-page warning');
       assert.equal(await form.getByLabel('Contact first name',{exact:true}).inputValue(),'Carys');
     }
     await page.getByRole('link',{name:'Back to applications',exact:true}).click();await heading('Admissions').waitFor();
     await page.locator('[data-card=ADM-101] [data-open]').click();await button('Resume editing').click();
     assert.equal(await form.getByLabel('Contact first name',{exact:true}).inputValue(),'Carys');
     await siblingEditor.click();assert.equal(await hollin.isChecked(),true);
   }
   if(shots){await candidates.scrollIntoViewIfNeeded();await save('sibling-links');}
   await siblingEditor.click();
   await verifyLayout();await page.evaluate(()=>window.scrollTo(0,0));await save('profile-edit');
   if(shots)await page.screenshot({path:resolve(shots,`admissions-profile-all-${width}-${colorScheme}.png`),fullPage:true});
   await form.getByRole('group',{name:'Parent or carer',exact:true}).scrollIntoViewIfNeeded();await save('profile-contact');
   await avatar.click();await item('Profile').click();await page.keyboard.press('Escape');
   assert.equal(await page.getByLabel('Family name',{exact:true}).inputValue(),'Cinderfern','Header must not clear dirty edits');
   await page.locator('#ad-edit select[name=ageBand]').selectOption('3–4 years');
   await page.locator('#ad-edit select[name=placement]').selectOption('Kindergarten group 3');
   assert.equal(await page.getByRole('alert').filter({hasText:'Enter both names'}).count(),0);
   await verifyLayout();await save('edit');
   await saveDetails().click();await heading('Merrinella Cinderfern').waitFor();
   await page.getByRole('status').filter({hasText:'Details saved.'}).waitFor();
   assert.equal(await page.evaluate(()=>window.dispatchEvent(new Event('beforeunload',{cancelable:true}))),true,'Save clears the exit guard');
   await page.reload();await heading('Merrinella Cinderfern').waitFor();
   const linked=name=>page.getByRole('link',{name,exact:true});
   await page.locator('.ad-linked-family > div').filter({hasText:'Hollin Copperfern'}).getByRole('link',{name:'Open application',exact:true}).click();await heading('Hollin Copperfern').waitFor();
   await page.locator('.ad-stage').getByText('Waiting list',{exact:true}).waitFor();
   await linked('Merrinella Cinderfern').waitFor();
   assert.equal(await linked('Lumi Marshlark').count(),0,'No transitive family match');
   await button('Edit details').click();await siblingEditor.click();
   await page.getByRole('checkbox',{name:/Merrinella Cinderfern ADM-101/}).uncheck();
   await saveDetails().click();
   await heading('Hollin Copperfern').waitFor();assert.equal(await linked('Merrinella Cinderfern').count(),0);
   await page.goto(canonical+'/explore/admissions/?application=ADM-101');await heading('Merrinella Cinderfern').waitFor();
   assert.equal(await linked('Hollin Copperfern').count(),0);await linked('Lumi Marshlark').waitFor();
   await page.getByText('Applicant details',{exact:true}).click();
   for(const text of ['5 Apr 2024','Carys Cinderfern','carys.cinderfern@example.com','07700 900765','cinderfern@example.com','KT1 1AA'])await page.getByText(text,{exact:true}).waitFor();
   await button('Edit details').click();
   for(const [label,value] of details)assert.equal(await page.locator('#ad-edit').getByLabel(label,{exact:true}).inputValue(),value);
   assert.equal(await page.locator('#ad-edit select[name=experience]').inputValue(),'yes');
   assert.equal(await page.locator('#ad-edit select[name=weekdays]').inputValue(),'no');
   await page.getByLabel('Contact first name').fill('Not saved');await siblingEditor.click();await lumi.uncheck();await button('Cancel edit').click();await linked('Lumi Marshlark').waitFor();
   await page.getByText('Applicant details',{exact:true}).click();await page.getByText('Carys Cinderfern',{exact:true}).waitFor();
   await page.getByText('3–4 years · Kindergarten group 3 · Kingston',{exact:true}).waitFor();
   const separate=await ctx.newPage();await separate.goto(canonical+'/explore/admissions/?application=ADM-101');
   await separate.getByRole('heading',{name:'Merrin Marshlark',exact:true}).waitFor();await separate.close();
   assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).sort()),existingLocalKeys);
   assert.equal(await page.evaluate(()=>Object.values(localStorage).some(value=>value.includes('Cinderfern'))),false);
   await page.locator('.ad-linked-family > div').filter({hasText:'Lumi Marshlark'}).getByRole('link',{name:'Open application',exact:true}).click();await heading('Lumi Marshlark').waitFor();
   await button('Send trial invitation email').click();await heading('Review email').waitFor();
   const trialDialog=page.getByRole('dialog',{name:'Review email',exact:true});
   const dialogRect=await trialDialog.evaluate(d=>{const r=d.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,innerW:innerWidth,innerH:innerHeight};});
   assert.match(await trialDialog.locator('dl').innerText(),/To:[\s\S]+Subject:[\s\S]+Trial invitation/);
   const metaStacks=dialog=>dialog.locator('dl').evaluate(list=>Array.from(list.children,row=>{
     const label=row.firstElementChild.getBoundingClientRect(),value=row.lastElementChild.getBoundingClientRect();
     return Math.abs(label.left-value.left)<1&&value.top>=label.bottom;
   }));
   assert.deepEqual(await metaStacks(trialDialog),[false,false],'Ordinary message headers keep aligned inline rows');
   assert.match(await trialDialog.locator('.ad-staging-note').innerText(),/Staging: No emails are sent/);
   assert.equal(await page.locator('.ad-staging-note').count(),1);
   assert.doesNotMatch(await trialDialog.innerText(),/example staff|Activity stays in this tab/i);
   if(width<=390)assert.deepEqual([dialogRect.x,dialogRect.y,dialogRect.w,dialogRect.h],[0,0,dialogRect.innerW,dialogRect.innerH]);
   else assert.ok(dialogRect.x>0&&dialogRect.y>0&&dialogRect.w<dialogRect.innerW&&dialogRect.h<dialogRect.innerH);
   assert.equal(await page.locator('#ad-review-title').evaluate(el=>el===document.activeElement),true);
   assert.match(await page.locator('.ad-review').innerText(),/11:20am to midday/);await verifyLayout();await save('trial');
   const actorSizes=()=>page.locator('.ad-actor-choice').evaluateAll(choices=>choices.map(choice=>{
     const rect=choice.getBoundingClientRect(),text=choice.querySelector('span'),label=text.getBoundingClientRect(),input=choice.querySelector('input').getBoundingClientRect();
     return {width:rect.width,height:rect.height,readable:label.top>=rect.top&&label.bottom<=rect.bottom&&label.right<=rect.right&&label.left>=input.right&&text.scrollWidth<=text.clientWidth};
   }));
   const beforeActors=await actorSizes();assert.ok(beforeActors.every(a=>a.readable&&a.height>=44));
   if(width>=1280){
     await actor('Rowan Valefern').focus();await page.keyboard.press('ArrowRight');assert.equal(await actor('Indra Amberwick').isChecked(),true);
     assert.deepEqual(await actorSizes(),beforeActors);await save('actor-desktop');
   }else{
     await page.locator('.ad-actor-choice').last().tap();assert.equal(await actor('Indra Amberwick').isChecked(),true);
     assert.deepEqual(await actorSizes(),beforeActors);
   }
   await button('Cancel').click();assert.equal(await button('Send trial invitation email').evaluate(el=>el===document.activeElement),true);
   await button('Send trial invitation email').click();await page.keyboard.press('Escape');
   assert.equal(await trialDialog.count(),0);assert.equal(await button('Send trial invitation email').evaluate(el=>el===document.activeElement),true);
   if(width===390&&colorScheme==='dark'){
     await page.setViewportSize({width:321,height:430});
     await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
     await button('Send trial invitation email').click();await trialDialog.waitFor();
     assert.deepEqual(await metaStacks(trialDialog),[true,true],'Large text stacks both label/value rows');
     const body=trialDialog.locator('.ad-message-body');
     const tail=body.getByText('Please reply to confirm if you can attend.',{exact:true});
     const getLayout=()=>trialDialog.evaluate(d=>{
       const body=d.querySelector('.ad-message-body'),last=body.lastElementChild,record=d.querySelector('[data-confirm]');
       const visible=e=>{const r=e.getBoundingClientRect(),clip=d.getBoundingClientRect();return Math.min(r.bottom,clip.bottom)-Math.max(r.top,clip.top);};
       return {height:body.getBoundingClientRect().height,tail:visible(last),record:visible(record),scrolls:d.scrollHeight>d.clientHeight};
     });
     const first=await getLayout();assert.ok(first.height>0&&first.scrolls&&first.record<=0,'The whole message scrolls; Record starts after the body');
     await trialDialog.locator('dl').scrollIntoViewIfNeeded();
     await tail.scrollIntoViewIfNeeded();assert.ok((await getLayout()).tail>0,'The end of the message can be read by scrolling');
     await trialDialog.getByRole('button',{name:'Send email',exact:true}).scrollIntoViewIfNeeded();assert.ok((await getLayout()).record>0,'Send remains reachable after the body');
     await page.setViewportSize({width:320,height:568});
     const largeActors=await actorSizes();assert.ok(largeActors.every(a=>a.readable&&a.height>=44));
     await actor('Rowan Valefern').focus();await page.keyboard.press('ArrowDown');assert.equal(await actor('Indra Amberwick').isChecked(),true);
     assert.deepEqual(await actorSizes(),largeActors);await page.locator('.ad-actor-group').scrollIntoViewIfNeeded();await save('actor-enlarged');
     await page.locator('.ad-actor-choice').first().tap();assert.equal(await actor('Rowan Valefern').isChecked(),true);
     assert.deepEqual(await actorSizes(),largeActors);await save('actor-enlarged-rowan');
     await page.keyboard.press('Escape');assert.equal(await trialDialog.count(),0);
     await action('Send trial invitation email');await action('Record trial attended');
     const checkLargeHeader=async (label,subject)=>{
       await button(label).click();const dialog=page.getByRole('dialog',{name:'Review email',exact:true});
       assert.deepEqual(await metaStacks(dialog),[true,true]);assert.equal(await dialog.locator('dd').last().innerText(),subject);
       if(subject==='Terms and conditions')assert.match(await dialog.locator('.ad-message-body').innerText(),/Lumi Marshlark/);
       const recipient=dialog.locator('dd').first();
       assert.equal(await recipient.evaluate(value=>{
         value.textContent='LongRecipientWithoutAnyBreakOpportunity'.repeat(3);
         const r=value.getBoundingClientRect(),d=value.closest('dialog');
         return value.scrollWidth<=value.clientWidth&&r.right<=d.getBoundingClientRect().right;
       }),true,'Long unbroken recipients stay inside the dialog');
       await dialog.getByRole('button',{name:'Send email',exact:true}).click();
     };
     await checkLargeHeader('Send offer email','Offer of a place');
     await checkLargeHeader('Send terms email','Terms and conditions');
     await page.evaluate(()=>{document.documentElement.style.fontSize='';});await page.setViewportSize({width,height});
   }
   if(!(width===390&&colorScheme==='dark')){
     await action('Send trial invitation email');await action('Record trial attended');await action('Send offer email');
     await button('Send terms email').click();await heading('Review email').waitFor();assert.match(await page.locator('.ad-message-body').innerText(),/Lumi Marshlark/);await save('terms');await button('Send email').click();
   }
   assert.equal(await button('Record Finance handoff').count(),0);await action('Record signed terms');
   assert.equal(await button('Record enrolment').count(),0);await action('Record Finance handoff');await action('Record Finance clearance');await action('Record enrolment');
   await page.locator('.ad-linked-family > div').filter({hasText:'Merrinella Cinderfern'}).getByRole('link',{name:'Open application',exact:true}).click();await page.locator('.ad-stage').getByText('New enquiry',{exact:true}).waitFor();
   await page.getByRole('link',{name:'Back to applications'}).click();await choose('Closed');
   assert.equal(await page.locator('.ad-lane .ad-card').count(),1);await page.getByText('Enrolled',{exact:true}).waitFor();
   await page.reload();await heading('Admissions').waitFor();assert.equal(await page.getByText('Enrolled',{exact:true}).count(),1);
   const archived=page.locator('[data-card=ADM-106]');assert.equal(await archived.locator('[data-move]').count(),0);
   await archived.locator('[data-open]').click();await heading('Lumi Marshlark').waitFor();
   const audit=page.locator('.ad-audit');assert.equal(await audit.evaluate(el=>el.open),false);
   await audit.locator(':scope > summary').click();await verifyLayout();await save('audit-log');
   assert.equal(await audit.getByText('Not sent',{exact:true}).count(),3);
   assert.equal(await audit.locator('time[datetime]').count(),9);
   await audit.getByText('Trial invitation',{exact:false}).click();
   assert.match(await audit.locator('.ad-audit-email:visible').innerText(),/marshlark.family@example.test[\s\S]+11:20am to midday/);
   assert.equal(await audit.getByText('Rowan Valefern',{exact:true}).count(),8);
   assert.equal(await audit.getByText('Indra Amberwick',{exact:true}).count(),1);
   assert.equal(await audit.getByText('Actor not recorded',{exact:true}).count(),1);
   await page.locator('.ad-linked-family > div').filter({hasText:'Merrinella Cinderfern'}).getByRole('link',{name:'Open application',exact:true}).click();
   assert.equal(await audit.locator('time').count(),0,'Sibling email never enters this child’s log');
   await page.getByRole('link',{name:'Back to applications'}).click();
   await button('Move Merrinella').click();await page.getByRole('dialog').getByRole('button',{name:/Withdraw application/}).click();
   const withdrawal=page.getByRole('dialog',{name:'Withdraw application'});await withdrawal.waitFor();
   assert.doesNotMatch(await withdrawal.innerText(),/example staff|No email for this action|Staging|Activity stays in this tab/i);
   const confirmWithdrawal=withdrawal.getByRole('button',{name:'Withdraw application'});
   await confirmWithdrawal.click();await withdrawal.getByRole('alert').filter({hasText:'Enter a reason'}).waitFor();
   assert.equal(await page.locator('[data-lane=new] [data-card=ADM-101]').count(),1);
   assert.equal(await actor('Rowan Valefern').isChecked(),true);
   await actor('Indra Amberwick').check();
   await withdrawal.getByLabel('Reason').fill('Family asked to withdraw.');await save('withdraw');await confirmWithdrawal.click();
   const closedCard=page.locator('[data-lane=closed] [data-card=ADM-101]');
   await closedCard.getByText('Withdrawn',{exact:true}).waitFor();await closedCard.locator('[data-open]').click();
   await audit.locator(':scope > summary').click();
   await audit.getByText('Application withdrawn',{exact:true}).waitFor();
   await audit.getByText('Indra Amberwick',{exact:true}).waitFor();
   await audit.getByText('Family asked to withdraw.',{exact:false}).waitFor();
   assert.equal(await audit.getByText('Not sent',{exact:true}).count(),0);
   if(width===390&&colorScheme==='dark'){
     await page.setViewportSize({width:320,height:568});
     await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
     const back=page.getByRole('link',{name:'Back to applications',exact:true});
     await back.scrollIntoViewIfNeeded();assert.equal(await back.locator('[aria-hidden=true]').innerText(),'←');await save('back-enlarged');
     await audit.getByText('Family asked to withdraw.',{exact:false}).scrollIntoViewIfNeeded();
     await verifyLayout();await save('withdrawal-audit-enlarged');
     await page.evaluate(()=>{document.documentElement.style.fontSize='';});await page.setViewportSize({width,height});
   }

   if(width===390&&colorScheme==='light'){
     await page.getByRole('link',{name:'Back to applications'}).click();
     const waiting=page.locator('[data-lane=waiting] [data-card=ADM-102]');
     await waiting.locator('[data-open]').click();await button('Edit details').click();
     await page.getByLabel('Email',{exact:true}).fill('');await saveDetails().click();
     await page.getByRole('link',{name:'Back to applications'}).click();
     await button('Move Hollin').click();await page.getByRole('dialog').getByRole('button',{name:/Send trial invitation email/}).click();
     await page.getByText('No email address on file',{exact:true}).waitFor();
     assert.equal(await button('Send email').count(),0);
     await button('Add email address').click();
     assert.equal(await page.getByLabel('Email',{exact:true}).evaluate(e=>e===document.activeElement),true);
     await page.getByLabel('Email',{exact:true}).fill('family.changed@example.test');await saveDetails().click();
     await page.getByRole('link',{name:'Back to applications'}).click();
     await button('Move Hollin').click();await page.getByRole('dialog').getByRole('button',{name:/Send trial invitation email/}).click();
     assert.equal(await actor('Indra Amberwick').isChecked(),true);
     await actor('Rowan Valefern').check();await button('Send email').click();
     const trial=page.locator('[data-lane=trial] [data-card=ADM-102]');
     await trial.getByText('Trial invited',{exact:true}).waitFor();await trial.locator('[data-open]').click();
     await audit.locator(':scope > summary').click();await audit.getByText('Trial invitation',{exact:false}).click();
     await audit.getByText('family.changed@example.test',{exact:false}).waitFor();
     await button('Edit details').click();await page.getByLabel('Email',{exact:true}).fill('later.changed@example.test');await saveDetails().click();
     await audit.locator(':scope > summary').click();await audit.getByText('Trial invitation',{exact:false}).click();
     await audit.getByText('family.changed@example.test',{exact:false}).waitFor();
     assert.equal(await audit.getByText('later.changed@example.test',{exact:false}).count(),0);
     await audit.getByText('Rowan Valefern',{exact:true}).waitFor();
     await page.goto(canonical+'/explore/admissions/?application=ADM-101');
     await audit.locator(':scope > summary').click();await audit.getByText('Indra Amberwick',{exact:true}).waitFor();
   }
   if(width===390&&!hosted){
    await page.goto((contractCandidate?'https://staging.colourstrings-portal.pages.dev':production)+'/explore/admissions/');await page.getByRole('alert').waitFor();
    runtime=true;await page.goto(canonical+'/explore/admissions/');await page.getByRole('alert').waitFor();
    runtime=false;badMarker=true;await page.goto(canonical+'/explore/admissions/');await page.getByRole('alert').waitFor();
   }
   assert.deepEqual(bad,[]);assert.deepEqual(errors,[]);await ctx.close();console.log(`PASS ${width} ${colorScheme}: board, sizing, distinct siblings, tab-only edits, previews, transitions, no external writes`);
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
