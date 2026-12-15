const {chromium}=require('playwright');const a=require('node:assert/strict');
const stage='https://colourstrings-portal-staging.pages.dev';
const roles=[
 {name:'Teacher',entry:'/explore/staff/?role=teacher',base:'/explore/staff/',tabs:[['day','/explore/staff/register'],['timetable','/explore/staff/timetable'],['notes','/explore/staff/notes']]},
 {name:'Office',entry:'/explore/staff/?role=office',base:'/explore/staff/',tabs:[['registers','/explore/staff/registers'],['activity','/explore/staff/activity'],['rooms','/explore/staff/rooms']]},
 {name:'Parent',entry:'/explore/parents/?role=parent',base:'/explore/parents/',tabs:[['timetable','/explore/parents/timetable'],['invoices','/explore/parents/invoices'],['messages','/explore/parents/messages']]},
];
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});try{
for(const width of [390,1440]){const c=await b.newContext({viewport:{width,height:900},colorScheme:'light',serviceWorkers:'block'});const p=await c.newPage();p.setDefaultTimeout(7000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
for(const role of roles){
  await p.goto(stage+role.entry);await p.locator('.hd-avatar').waitFor();
  for(const [tab,want] of role.tabs){
    const inDialog=await p.locator(`dialog [data-tab=${tab}]`).count();
    if(width<700&&inDialog){await p.locator('[data-nav=sections]').click();await p.locator(`dialog [data-tab=${tab}]`).click();}
    else await p.locator(`[data-tab=${tab}]:visible`).first().click();
    await p.waitForFunction(u=>location.pathname.startsWith(u),want);
    // Back returns to the previous page, Forward restores it
    const before=new URL(p.url()).pathname;await p.goBack();await p.waitForFunction(u=>location.pathname!==u,before);
    await p.goForward();await p.waitForFunction(u=>location.pathname.startsWith(u),want);
    a.ok(await p.locator('#app').textContent(),'panel rendered');
  }
  // Deep link (no role parameter) loads the same section and survives reload
  const last=role.tabs[role.tabs.length-1][1];
  await p.goto(stage+last+'/');await p.waitForFunction(u=>location.pathname.startsWith(u),last);
  const before=(await p.locator('h1, h2').allTextContents()).join('|');
  await p.reload();await p.waitForFunction(u=>location.pathname.startsWith(u),last);
  const after=(await p.locator('h1, h2').allTextContents()).join('|');
  a.ok(after.length>0 && after===before,`${role.name} deep link reload: ${before} vs ${after}`);
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`${role.name} no sideways scroll`);
  console.log(`PASS ${width}px ${role.name}: ${role.tabs.map(t=>t[0]).join(', ')} routed, back/forward, deep-link reload`);
}
a.deepEqual(errors,[]);await c.close();}
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
