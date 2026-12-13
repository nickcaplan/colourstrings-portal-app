const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium}=require('playwright');
const origin=process.env.PORTAL_SMOKE_ORIGIN||'https://colourstrings-portal.pages.dev',dir=path.resolve(process.argv[2]||'deploy');
assert.ok(['https://staging.colourstrings-portal.pages.dev','https://colourstrings-portal.pages.dev'].includes(origin));
const shots=process.env.PORTAL_COMPACT_PROOF;
const types={'.js':'application/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.jpg':'image/jpeg','.svg':'image/svg+xml'};
(async()=>{const b=await chromium.launch();try{for(const [width,theme,scale] of [[390,'dark',100],[320,'dark',200],[320,'light',200],[1440,'light',100]]){
  const c=await b.newContext({viewport:{width,height:920},colorScheme:theme,serviceWorkers:'block'});
  await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==origin||r.request().method()!=='GET')return r.abort();const target=u.pathname==='/explore/staff/messages'?'/explore/staff/index.html':u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname;const f=path.resolve(dir,'.'+target);if(!f.startsWith(dir+path.sep)||!fs.existsSync(f))return r.fulfill({status:404});return r.fulfill({body:fs.readFileSync(f),contentType:types[path.extname(f)]||'application/octet-stream'});});
  const p=await c.newPage();p.setDefaultTimeout(5000);await p.goto(origin+'/explore/');await p.getByRole('link',{name:'Teacher',exact:true}).click();await p.getByRole('button',{name:/^Messages/}).click();await p.getByRole('button',{name:'New message',exact:true}).click();
  if(scale===200)await p.addStyleTag({content:'.tc-compose .tcsum {font-size:200%!important}'});
  const measure=()=>p.locator('.tc-compose .tcsum').evaluate(e=>({height:e.getBoundingClientRect().height, fits:e.scrollWidth<=e.clientWidth&&document.documentElement.scrollWidth<=innerWidth, expanded:e.getAttribute('aria-expanded')}));
  const verify=async(name)=>{const m=await measure();assert.equal(m.expanded,'false');assert.ok(m.height>=44&&m.height<=(scale===200?115:50)&&m.fits,JSON.stringify(m));if(shots){fs.mkdirSync(shots,{recursive:true});await p.screenshot({path:path.join(shots,`${name}-${width}-${theme}-${scale}.png`)});}return m.height;};
  const empty=await verify('empty');await p.locator('[data-act=tcto]').click();await p.getByRole('button',{name:'Teachers',exact:true}).click();
  await p.locator('[data-tcteacher]').first().check();await p.locator('[data-tcteacher]').last().check();assert.ok(await p.locator('[data-tcall]').evaluate(e=>e.indeterminate&&!e.closest('.tc-groups')));await p.locator('[data-act=tcto]').click();assert.equal(await p.locator('#tcSumT').innerText(),'Teachers · 2 teachers');const picked=await verify('picked');
  console.log(`PASS ${width} ${theme} ${scale}%: empty ${empty}px, two teachers ${picked}px`);await c.close();
}}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
