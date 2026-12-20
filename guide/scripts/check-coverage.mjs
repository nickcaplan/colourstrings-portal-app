#!/usr/bin/env node
/**
 * Coverage check for the guide.
 * 1. Every route in docs/portal-routes.txt is mentioned in docs/SCREEN-MAP.md.
 * 2. Every guide page named in SCREEN-MAP.md exists in the repo root.
 * 3. Every internal href in generated pages resolves to a real file.
 * 4. Every image referenced by generated pages exists in assets/.
 * 5. The dated verification block stays out of the reader-facing pages.
 * Exits non-zero and prints what is missing when any check fails.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fail = [];
const publicPortalLinks = new Set([
  'https://colourstrings-portal.pages.dev/explore/',
  'https://colourstrings-portal.pages.dev/explore/admissions/guide/',
]);

// 1. routes covered by the screen map
const routes = fs.readFileSync(path.join(root, "docs/portal-routes.txt"), "utf8")
  .split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#"));
const map = fs.readFileSync(path.join(root, "docs/SCREEN-MAP.md"), "utf8");
for (const r of routes) {
  if (!map.includes(r)) fail.push(`route not in SCREEN-MAP.md: ${r}`);
}

// 2. guide pages named in the map exist
const pageRefs = new Set([...map.matchAll(/([a-z-]+\.html)/g)].map(m => m[1]));
for (const p of pageRefs) {
  if (!fs.existsSync(path.join(root, p))) fail.push(`page in SCREEN-MAP.md missing: ${p}`);
}

// 3–5. links, images, and reader-facing copy in generated pages
const pages = fs.readdirSync(root).filter(f => f.endsWith(".html"));
for (const p of pages) {
  const html = fs.readFileSync(path.join(root, p), "utf8");
  if (/checked on \d{1,2} [a-z]+ \d{4}|other screenshots may show an earlier version|<aside class="status">/i.test(html))
    fail.push(`${p}: dated verification block should not be visible in the guide`);
  if (!/<link rel="icon" href="\/favicon\.ico" sizes="any">/.test(html)) fail.push(`${p}: missing the Portal favicon`);
  const hrefs = [...html.matchAll(/href=(["'])([^"'#]+)\1/g)].map(m => m[2]);
  if (!hrefs.includes('https://colourstrings-portal.pages.dev/explore/'))
    fail.push(`${p}: missing canonical Explore link`);
  for (const href of hrefs) {
    if (href === '/favicon.ico' || publicPortalLinks.has(href)) continue;
    if (href.startsWith('/explore') || /^https?:/.test(href)) {
      fail.push(`${p}: Portal link does not use the approved canonical destination: ${href}`);
      continue;
    }
    if (!fs.existsSync(path.join(root, href.split('?')[0]))) fail.push(`${p}: broken link ${href}`);
  }
  for (const [img] of html.matchAll(/<img[^>]+src="assets\/shots\/[^>]+>/g)) {
    if (!/\bwidth="[1-9]\d*"/.test(img) || !/\bheight="[1-9]\d*"/.test(img))
      fail.push(`${p}: Guide screenshot must reserve its intrinsic dimensions`);
  }
  for (const m of html.matchAll(/src="([^"]+)"/g)) {
    const src = m[1].split("?")[0];
    if (/^https?:/.test(src)) continue;
    if (!fs.existsSync(path.join(root, src))) fail.push(`${p}: missing image ${m[1]}`);
  }
}

if (fail.length) {
  console.error("Coverage check failed:");
  for (const f of fail) console.error("  - " + f);
  process.exit(1);
}
console.log(`Coverage OK: ${routes.length} routes mapped, ${pageRefs.size} guide pages, ${pages.length} pages link-checked.`);

// Check current guide coverage as part of the existing CI entry point.
await import("./check-guide-contract.mjs");
