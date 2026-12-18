const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const artefacts = process.argv.slice(2);
const shots = process.env.PORTAL_ENTRY_SHOTS;
if (shots) fs.mkdirSync(shots, {recursive:true});
const mime = {'.js':'application/javascript','.css':'text/css','.json':'application/json','.html':'text/html','.jpg':'image/jpeg','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.webmanifest':'application/manifest+json'};
const hosts = { staging:'https://staging.colourstrings-portal.pages.dev', production:'https://colourstrings-portal.pages.dev' };
function resolveAsset(root, url) {
 const rules=fs.readFileSync(path.join(root,'_redirects'),'utf8').split('\n').map(l=>l.trim().split(/\s+/));
 const rule=rules.find(([from])=>from&&(from.endsWith('*')?url.pathname.startsWith(from.slice(0,-1)):from===url.pathname));
 if (rule&&rule[2]!=='200') return {status:+rule[2],headers:{location:rule[1]}};
 const file=path.resolve(root,'.'+(rule?.[1]??url.pathname));
 const dist=(rule?.[1]??url.pathname).endsWith('/')?path.join(file,'index.html'):file;
 if(!dist.startsWith(root+path.sep)||!fs.existsSync(dist)||!fs.statSync(dist).isFile()) return {status:404,contentType:'text/html',body:'Not found'};
 return {status:200,contentType:mime[path.extname(dist)]||'application/octet-stream',body:fs.readFileSync(dist)};
}
(async()=>{
 const b=await chromium.launch();
 try{
  for(const spec of artefacts){
   const [env,setting,root]=spec.split(',');
   const canonical=hosts[env], other=hosts[env==='production'?'staging':'production'];
   assert.ok(root.startsWith('/')); const off=setting==='sign-in-off';
   const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');const f=resolveAsset(root,u);res.writeHead(f.status,f.headers??{'content-type':f.contentType});res.end(f.body);});
   await new Promise(r=>server.listen(0,'127.0.0.1',r));const site=`http://127.0.0.1:${server.address().port}`;
   const allowed=[];
   const run=async(origin,width,fail,routine)=>{
    const c=await b.newContext({viewport:{width,height:850},colorScheme:width>1000?'dark':'light'});
    await c.route('**/*',async r=>{
     const q=r.request(),u=new URL(q.url());
     if(q.method()!=='GET'||u.origin!==origin){allowed.push(q.method());return r.abort();}
     if(fail&&u.pathname===fail.path)return r.fulfill(fail.response);
     if(origin===site) return r.continue();
     const f=resolveAsset(root,u);return r.fulfill(f);
    });
    const p=await c.newPage();p.setDefaultTimeout(4200);p.on('pageerror',e=>allowed.push(e.message));
    try{await routine(p);}finally{await c.close();}
   };
   const title=(p,name)=>p.getByRole('heading',{name,exact:true}).waitFor();
   if(off){
    for(const width of [320,390,1440])await run(site,width,null,async p=>{
     for(const route of ['/','/staff/','/parents/','/staff/messages','/parents/invoices/FAM-204','/staff/?join=fiction-only']){
      await p.goto(site+route);await title(p,'Explore Colourstrings');assert.equal(new URL(p.url()).pathname,'/explore/');assert.equal(await p.locator('input[type=password]').count(),0);
     }
     if(shots&&width===390)await p.screenshot({path:path.join(shots,`${env}-chooser-phone.png`)});
     for(const role of ['Teacher','Office','Parent']){
      await p.goto(site+'/explore/');await p.getByRole('link',{name:role,exact:true}).click();await p.locator('.hd-avatar').waitFor();
      assert.equal(await p.locator('input[type=password], [data-tab=onboarding], [data-act=peopleedit], [data-act=invnew]').count(),0);
      assert.ok(await p.evaluate(()=>Object.keys(localStorage).every(k=>k.startsWith('cms-portal-guest-v1'))));
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(shots&&width===1440&&role==='Office')await p.screenshot({path:path.join(shots,`${env}-office-desktop.png`)});
     }
    });
    await run(canonical,390,null,async p=>{await p.goto(canonical+'/explore/');await title(p,'Explore Colourstrings');});
    for(const failure of [null,{path:'/explore/guest-config.json',response:{status:404}},{path:'/explore/guest-config.json',response:{status:200,contentType:'application/json',body:JSON.stringify({format:1,environment:'wrong',data:'fictional',backend:false,entry:'guest-only',signIn:false})}},{path:'/portal-runtime.json',response:{status:200,contentType:'application/json',body:'{}'}},{path:'/portal-runtime.json',response:{status:200,contentType:'text/html',body:'ambiguous'}}]){
     await run(failure?site:other,390,failure,async p=>{
      await p.goto((failure?site:other)+'/explore/staff/?role=office');await p.getByRole('alert').getByText('This view is unavailable.').waitFor();assert.deepEqual(await p.evaluate(()=>Object.keys(localStorage)),[]);
     });
    }
   }else await run(site,390,null,async p=>{
    await p.goto(site+'/');await title(p,'Teacher sign in');await p.locator('input[type=password]').waitFor();
    await p.goto(site+'/parents/');await title(p,'Parent sign in');await p.locator('input[type=password]').waitFor();
    assert.equal((await p.goto(site+'/explore/')).status(),env==='production'?404:200);
   });
   server.close();assert.deepEqual(allowed,[]);console.log('PASS',env,setting,'entry routes, roles or restored sign-ins, and no external/write HTTP');
  }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1);});
