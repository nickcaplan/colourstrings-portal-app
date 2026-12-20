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
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base =
    process.env.PORTAL_ORIGIN || `http://127.0.0.1:${server.address().port}`;
  const live = !!process.env.PORTAL_ORIGIN;
  const cleanOrigin = process.env.PORTAL_CLEAN_ORIGIN === "1";
  const b = await chromium.launch();
  try {
    for (const [w, h, dark] of [
      [320, 850, false],
      [390, 850, false],
      [390, 850, true],
      [1440, 1000, false],
      [1440, 1000, true],
    ]) {
      const c = await b.newContext({
        viewport: { width: w, height: h },
        colorScheme: dark ? "dark" : "light",
        reducedMotion: "reduce",
      });
      const hits = [],
        faults = [];
      await c.route("**/*", (r) => {
        const q = r.request();
        if (
          new URL(q.url()).origin === base &&
          ["GET", "HEAD"].includes(q.method())
        )
          return r.continue();
        hits.push(`${q.method()} ${q.url()}`);
        return r.abort();
      });
      const p = await c.newPage();
      p.setDefaultTimeout(5000);
      p.on("pageerror", (e) => faults.push(e.message));
      await p.goto(base + "/explore/");
      await p.getByRole("heading", { name: "Explore Colourstrings" }).waitFor();
      assert.doesNotMatch(await p.locator("body").innerText(), /fictional data|\bdemo\b|\btest account\b/i);
      assert.equal(await p.locator("input[type=password]").count(), 0);
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth),
        w,
      );
      await p.screenshot({
        path: `${shots}/${live ? "live" : "local"}-${w}-${dark ? "dark" : "light"}-chooser.png`,
      });
      await p.getByRole("link", { name: "Teacher", exact: true }).click();
      await p.locator(".hd-avatar").waitFor();
      assert.doesNotMatch(await p.locator("body").innerText(), /fictional data|\bdemo\b|\btest account\b/i);
      await p.screenshot({path:`${shots}/${live?"live":"local"}-${w}-${dark?"dark":"light"}-teacher.png`});
      assert.equal(await p.locator("input[type=password]").count(), 0);
      assert.match(new URL(p.url()).pathname, /^\/explore\/staff\//);
      await p.locator(".hd-avatar").click();
      await p.getByRole("menuitem", { name: "Choose a role" }).click();
      await p.getByRole("link", { name: "Office", exact: true }).click();
      await p.locator(".hd-avatar").waitFor();
      const menu=p.getByRole('button',{name:'Menu',exact:true});
      if(await menu.isVisible()) await menu.click();
      await p.locator('#portal-menu').getByRole('link',{name:'Registers',exact:true}).waitFor();
      await p.keyboard.press('Escape'); await p.locator('#portal-menu').waitFor({state:'hidden'});
      assert.equal(await p.getByText("Onboarding", { exact: true }).count(), 0);
      await p.screenshot({path:`${shots}/${live?"live":"local"}-${w}-${dark?"dark":"light"}-office.png`});
      await p.locator(".hd-avatar").click();
      await p.getByRole("menuitem", { name: "Choose a role" }).click();
      await p.getByRole("link", { name: "Parent", exact: true }).click();
      await p
        .getByRole("button", { name: "Report an absence", exact: true })
        .waitFor();
      assert.equal(await p.locator("input[type=password]").count(), 0);
      assert.match(new URL(p.url()).pathname, /^\/explore\/parents\//);
      await p.reload();
      await p
        .getByRole("button", { name: "Report an absence", exact: true })
        .waitFor();
      if (w >= 390)
        await p.screenshot({
          path: `${shots}/${live ? "live" : "local"}-${w}-${dark ? "dark" : "light"}-parent.png`,
        });
      const keys = await p.evaluate(() => Object.keys(localStorage));
      assert.deepEqual(
        keys.filter((k) => k.includes("-demo-")),
        [],
      );
      assert.ok(keys.some((k) => k.startsWith("cms-portal-guest-v1")));
      await p.goto(base + "/staff/");
      await p.getByRole("heading", { name: "Teacher sign in" }).waitFor();
      await p.goto(base + "/parents/");
      await p.getByRole("heading", { name: "Parent sign in" }).waitFor();
      if (cleanOrigin) {
        const regular = await c.newPage();
        await regular.goto(base + '/staff/');
        await regular.locator('input[name=email]').fill('teacher@example.test');
        await regular.locator('input[name=password]').fill('demo');
        await regular.locator('form button[type=submit]').click();
        await regular.getByRole('heading',{name:'Nell Wrenford'}).waitFor();
        await regular.goto(base + '/parents/');
        await regular.getByRole('heading',{name:'Parent sign in'}).waitFor();
        await regular.locator('input[name=email]').fill('parent@example.test');
        await regular.locator('input[name=password]').fill('demo');
        await regular.locator('form button[type=submit]').click();
        await regular.getByRole('heading',{name:'Alderby family'}).waitFor();
        await regular.close();
      }
      assert.deepEqual(hits, []);
      assert.deepEqual(faults, []);
      await c.close();
      console.log(
        "PASS",
        w,
        dark ? "dark" : "light",
        "choice, Teacher/Office/Parent, isolated state, standard logins, no external/write HTTP",
      );
    }
    if (!live) {
      marker = false;
      const absent = await b.newPage();
      await absent.goto(base + "/explore/staff/?role=office");
      await absent.getByRole("alert").getByText("This view is unavailable.").waitFor();
      await absent.close(); marker = true;
      ready = false;
      const p = await b.newPage();
      await p.goto(base + "/explore/staff/?role=office");
      await p
        .getByRole("alert")
        .getByText("This view is unavailable.")
        .waitFor();
      assert.equal(await p.locator(".hd-avatar").count(), 0);
      assert.deepEqual(await p.evaluate(() => Object.keys(localStorage)), []);
      console.log(
        "PASS fail closed before any state with hosted runtime configuration",
      );
    }
  } finally {
    await b.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  server.close();
  process.exitCode = 1;
});
