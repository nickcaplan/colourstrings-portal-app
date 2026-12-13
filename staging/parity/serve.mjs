import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
const api = new URL(process.env.API_URL);
assert.equal(api.hostname,'127.0.0.1');
assert.match(process.env.PUBLISHABLE_KEY,/^sb_publishable_/);
const runtime = JSON.stringify({environment:'local',api:api.origin,publishableKey:process.env.PUBLISHABLE_KEY});
const root = resolve(process.argv[2]);
const mime = { '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.jpg':'image/jpeg', '.png':'image/png', '.ico':'image/x-icon', '.webmanifest':'application/manifest+json', '.html':'text/html' };
const server = createServer(async (req,res)=>{
  const route = new URL(req.url,'http://127.0.0.1').pathname;
  if(route==='/portal-runtime.json'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(runtime);return;}
  const file=resolve(root,`.${route.endsWith('/')?`${route}index.html`:route}`);
  if(!file.startsWith(root+sep)){res.writeHead(404).end();return;}
  try{const content=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)] ?? 'application/octet-stream'}).end(content);}
  catch{res.writeHead(404).end();}
});
server.listen(5201,'127.0.0.1',()=>console.log('Local parity app is ready'));
