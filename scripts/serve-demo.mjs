// Serves dist-demo/ on one origin so the staff and parents demo apps share the same in-browser demo data.
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const root = path.resolve("dist-demo"); const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json" };
http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
  let f = path.join(root, p);
  const app = /^\/(staff|parents)\//.exec(p);
  if (app && !path.extname(p.replace(/\/index\.html$/, "")) && !fs.existsSync(f)) f = path.join(root, app[1], "index.html");
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end("not found"); }
  res.writeHead(200, { "content-type": types[path.extname(f)] ?? "application/octet-stream" }); fs.createReadStream(f).pipe(res);
}).listen(5173, () => console.log("demo on http://localhost:5173/staff/ and /parents/"));
