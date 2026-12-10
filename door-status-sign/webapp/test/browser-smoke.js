/* Loads the app in headless Chromium, checks for errors and saves screenshots.
 * Run: node test/browser-smoke.js [outDir]   (serves the webapp folder itself) */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const out = process.argv[2] || path.join(root, 'test', 'shots');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };

function serve() {
  return new Promise(function (resolve) {
    const srv = http.createServer(function (req, res) {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/') p = '/index.html';
      const file = path.join(root, path.normalize(p));
      if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    srv.listen(0, '127.0.0.1', function () { resolve(srv); });
  });
}

(async function () {
  fs.mkdirSync(out, { recursive: true });
  const srv = await serve();
  const url = 'http://127.0.0.1:' + srv.address().port + '/' + (process.env.PAGE || 'index.html');
  const browser = await chromium.launch();
  const problems = [];
  async function open(viewport, scale) {
    const ctx = await browser.newContext({ viewport: viewport, deviceScaleFactor: scale || 1 });
    const page = await ctx.newPage();
    page.on('console', function (m) { if (m.type() === 'error') problems.push('console: ' + m.text()); });
    page.on('pageerror', function (e) { problems.push('pageerror: ' + e.message); });
    await page.goto(url);
    await page.waitForFunction(function () { return document.documentElement.dataset.ready === '1'; }, null, { timeout: 15000 });
    return page;
  }
  const page = await open({ width: 1280, height: 900 }, 1);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(out, 'desktop-edit.png') });
  await page.click('#tabbtn-devices');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(out, 'desktop-devices.png') });
  await page.click('#tabbtn-settings');
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(out, 'desktop-settings.png') });
  const phone = await open({ width: 390, height: 844 }, 2);
  await phone.waitForTimeout(300);
  await phone.screenshot({ path: path.join(out, 'phone-edit.png'), fullPage: true });
  await phone.click('#tabbtn-devices');
  await phone.waitForTimeout(1500);
  await phone.screenshot({ path: path.join(out, 'phone-devices.png'), fullPage: true });
  const state = await page.evaluate(function () {
    const a = globalThis.DS.app;
    return { sign: a.syncOf(a.slots.sign), selector: a.syncOf(a.slots.selector), n: a.config.statuses.length,
      signPack: a.sims.sign.pack.length, selPack: a.sims.selector.pack.length };
  });
  console.log(JSON.stringify(state));
  console.log(problems.length ? 'PROBLEMS\n' + problems.join('\n') : 'no console errors');
  await browser.close();
  srv.close();
  process.exit(problems.length ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
