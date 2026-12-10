/* End-to-end test of the page in headless Chromium, against the built-in
 * simulator and against extra simulated devices attached the way real
 * hardware is (so the connect, relay, read-back and fall-back paths run).
 * Run: node test/browser-test.js            tests index.html
 *      PAGE=dist/door-sign-setup.html node test/browser-test.js   tests the single-file build */
'use strict';
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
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

let passed = 0;
async function step(name, fn) {
  try { await fn(); passed++; console.log('ok  ' + name); }
  catch (e) { console.log('FAIL ' + name + '\n     ' + String(e && e.stack || e).split('\n').slice(0, 4).join('\n     ')); throw e; }
}

(async function () {
  const srv = await serve();
  const url = 'http://127.0.0.1:' + srv.address().port + '/' + (process.env.PAGE || 'index.html');
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const problems = [];
  page.on('console', function (m) { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  page.on('pageerror', function (e) { problems.push('pageerror: ' + e.message); });
  const ready = function () { return page.waitForFunction(function () { return document.documentElement.dataset.ready === '1'; }, null, { timeout: 15000 }); };
  const app = function (fn, arg) { return page.evaluate(fn, arg); };
  const until = function (fn, arg, ms) { return page.waitForFunction(fn, arg, { timeout: ms || 6000 }); };
  // The page redraws its lists and form on the next animation frame.
  const settle = function () { return page.evaluate(function () { return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); }); }); };

  try {
    await page.goto(url);
    await ready();

    await step('starts with both simulated devices holding the list', async function () {
      const s = await app(function () {
        const a = DS.app;
        return { sign: a.syncOf(a.slots.sign), sel: a.syncOf(a.slots.selector), mode: a.slots.sign.mode + '/' + a.slots.selector.mode,
          font: document.fonts.check('700 40px "Barlow Condensed"'), top: document.getElementById('sendTop').textContent };
      });
      assert.deepStrictEqual(s, { sign: 'ok', sel: 'ok', mode: 'sim/sim', font: true, top: 'Up to date' });
    });

    await step('typing changes the list, the preview and the sync state', async function () {
      await page.click('#statusList li:nth-child(3) .pick');
      await page.fill('#fLine0', 'With a');
      await page.fill('#fLine1', 'customer');
      await page.fill('#fCaption', 'back soon');
      await page.waitForTimeout(100);
      const s = await app(function () {
        const a = DS.app;
        return { label: document.querySelector('#statusList li:nth-child(3) b').textContent,
          sync: a.syncOf(a.slots.sign), top: document.getElementById('sendTop').textContent,
          pip: !document.getElementById('devPip').hidden, readout: document.getElementById('readout').textContent };
      });
      assert.strictEqual(s.label, 'WITH A CUSTOMER');
      assert.strictEqual(s.sync, 'diff');
      assert.strictEqual(s.top, 'Send to simulator');
      assert.strictEqual(s.pip, true);
      assert.ok(/mm tall/.test(s.readout), s.readout);
    });

    await step('Send copies the list; the simulated screens match the preview pixel for pixel', async function () {
      await page.click('#sendTop');
      await until(function () { const a = DS.app; return a.syncOf(a.slots.sign) === 'ok' && a.syncOf(a.slots.selector) === 'ok'; });
      const s = await app(function () {
        const a = DS.app, cfg = a.config, R = DS.render, C = DS.codec;
        const same = function (x, y) { return x.length === y.length && x.every(function (v, i) { return v === y[i]; }); };
        const signOk = cfg.statuses.every(function (st, i) {
          return same(C.decodeImage(a.sims.sign.parsed.entries[i].image, 800, 480).data, R.signImage(st, 800, 480).data);
        });
        const selOk = cfg.statuses.every(function (st, i) {
          return same(C.decodeImage(a.sims.selector.parsed.entries[i].image, 240, 240).data, R.selectorImage(st, i, cfg.statuses.length, 240, 240).data);
        });
        return { signOk: signOk, selOk: selOk, name: a.sims.sign.parsed.entries[2].name, src: a.sims.sign.parsed.source.statuses[2].lines[1],
          sprites: a.sims.selector.parsed.sprites.map(function (x) { return x.id; }).join(','), signSprite: a.sims.sign.parsed.sprites[0].id,
          top: document.getElementById('sendTop').textContent };
      });
      assert.deepStrictEqual(s, { signOk: true, selOk: true, name: 'WITH A CUSTOMER', src: 'customer', sprites: '1,2,3,4', signSprite: 16, top: 'Up to date' });
    });

    await step('the knob steps through the list and the sign follows after the pause', async function () {
      await page.click('#tabbtn-devices');
      const before = await app(function () { return DS.app.sims.sign.current; });
      await page.click('#turnR');
      await page.click('#turnR');
      const mid = await app(function () { return { shown: DS.app.sims.selector.shown, sign: DS.app.sims.sign.current, footer: DS.app.sims.selector.footer }; });
      assert.strictEqual(mid.shown, (before + 2) % 6);
      assert.strictEqual(mid.sign, before, 'the sign must not change before the pause');
      assert.strictEqual(mid.footer, 2);
      await until(function (want) { return DS.app.sims.sign.current === want && DS.app.sims.selector.footer === 1; }, (before + 2) % 6);
      await until(function () { return !!DS.app.sims.sign.display && DS.app.sims.sign.refreshUntil === 0; });
      await settle();
      const text = await page.textContent('#dev-sign [data-f="showing"]');
      assert.ok(/WITH A CUSTOMER/.test(text), text);
      await page.click('#turnL');
      await page.click('#pressBtn');                       // a press sends at once
      await until(function (want) { return DS.app.sims.sign.current === want; }, (before + 1) % 6, 1500);
      await page.focus('#cvSel');
      await page.keyboard.press('ArrowRight');
      await until(function (want) { return DS.app.sims.selector.shown === want; }, (before + 2) % 6, 1000);
      // let that last turn reach the sign before the next step (a pending knob choice wins over the page)
      await until(function (want) { return DS.app.sims.sign.current === want && DS.app.sims.selector.footer === 1; }, (before + 2) % 6);
    });

    await step('"Show on the sign" sets the status from the editor and the selector follows', async function () {
      await page.click('#tabbtn-edit');
      await page.click('#statusList li:nth-child(5) .pick');
      await page.click('#showNowBtn');
      await until(function () { return DS.app.sims.sign.current === 4 && DS.app.sims.selector.shown === 4; });
    });

    await step('add, duplicate, reorder, delete and undo', async function () {
      await page.click('#addBtn');
      await page.fill('#fLine0', 'At lunch');
      await page.fill('#fLine1', '');
      assert.strictEqual(await app(function () { return DS.app.config.statuses.length; }), 7);
      await page.click('#dupBtn');
      assert.strictEqual(await app(function () { return DS.app.config.statuses.length; }), 8);
      await app(function () { document.getElementById('sDefault').value = '2'; document.getElementById('sDefault').dispatchEvent(new Event('change')); });
      await page.click('#statusList li:nth-child(3) .ord button:nth-child(1)');     // move the power-up status up
      let s = await app(function () { const c = DS.app.config; return { def: c.defaultIndex, label: DS.model.labelFor(c.statuses[c.defaultIndex]) }; });
      assert.deepStrictEqual(s, { def: 1, label: 'WITH A CUSTOMER' });
      await page.click('#statusList li:nth-child(8) .pick');
      await page.click('#delBtn');
      assert.strictEqual(await app(function () { return DS.app.config.statuses.length; }), 7);
      await page.click('#toast button');                                              // Undo
      s = await app(function () { const c = DS.app.config; return { n: c.statuses.length, def: c.defaultIndex }; });
      assert.deepStrictEqual(s, { n: 8, def: 1 });
      await page.click('#delBtn');
    });

    await step('colour, light and size controls', async function () {
      await page.click('#statusList li:nth-child(7) .pick');
      await page.click('#swatches .sw[data-hex="#EB37C8"]');
      await app(function () {
        const set = function (id, v) { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
        set('fLevel', '40'); set('fScale', '70');
      });
      await page.uncheck('#fUpper');
      let s = await app(function () { return DS.app.config.statuses[6]; });
      assert.strictEqual(s.color, '#EB37C8'); assert.strictEqual(s.level, 40); assert.strictEqual(s.scale, 70); assert.strictEqual(s.uppercase, false);
      await until(function () { return document.querySelector('#statusList li:nth-child(7) b').textContent === 'At lunch'; }, null, 1500);   // the list redraws on the next frame
      await page.uncheck('#fLightOn');
      await settle();
      assert.strictEqual(await page.isDisabled('#fLevel'), true);
      await app(function () { const e = document.getElementById('fColor'); e.value = '#12ab34'; e.dispatchEvent(new Event('input', { bubbles: true })); });
      await settle();
      s = await app(function () { return { c: DS.app.config.statuses[6].color, picked: document.getElementById('swCustom').classList.contains('picked') }; });
      assert.deepStrictEqual(s, { c: '#12AB34', picked: true });
    });

    await step('the list survives a reload', async function () {
      await page.waitForTimeout(400);
      const before = await app(function () { return JSON.stringify(DS.app.config); });
      await page.reload();
      await ready();
      assert.strictEqual(await app(function () { return JSON.stringify(DS.app.config); }), before);
    });

    await step('save to a file and open it again', async function () {
      await page.click('#tabbtn-settings');
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportBtn')]);
      const file = path.join(os.tmpdir(), 'doorsign-export-' + process.pid + '.json');
      await dl.saveAs(file);
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      assert.strictEqual(saved.statuses.length, 7);
      await page.click('#resetBtn');
      assert.strictEqual(await app(function () { return DS.app.config.statuses.length; }), 6);
      await page.setInputFiles('#importFile', file);
      await until(function () { return DS.app.config.statuses.length === 7; });
      fs.unlinkSync(file);
      await page.setInputFiles('#importFile', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"nope":1}') });
      await page.waitForTimeout(150);
      assert.strictEqual(await app(function () { return DS.app.config.statuses.length; }), 7, 'a bad file must not replace the list');
    });

    await step('a selector connected like hardware reaches the sign through its relay', async function () {
      await page.click('#tabbtn-devices');
      const s = await app(async function () {
        const a = DS.app, S = DS.sim, P = DS.pack;
        window.hwSign = new S.SimDevice(P.KIND_SIGN, { name: 'DoorSign-A1B2', refreshMs: 50 });
        window.hwSel = new S.SimDevice(P.KIND_SELECTOR, { name: 'DoorSel-C3D4' });
        window.hwSel.linkTo(window.hwSign);
        window.hwSelLink = S.simLink(window.hwSel, { mtu: 20, maxPayload: 120, latency: 1 });   // a small radio packet size
        await a.adopt(window.hwSelLink, 'ble');
        return { sel: a.slots.selector.mode, sign: a.slots.sign.mode, signName: a.slots.sign.dev.info.name,
          signSync: a.syncOf(a.slots.sign), knobHidden: document.getElementById('knobCtl').hidden };
      });
      assert.deepStrictEqual(s, { sel: 'ble', sign: 'relay', signName: 'DoorSign-A1B2', signSync: 'empty', knobHidden: true });
      await settle();
      assert.strictEqual((await page.textContent('#dev-sign [data-f="mode"]')).trim(), 'Via the selector');
      assert.strictEqual((await page.textContent('#sendMain')).trim(), 'Send to devices');
      await page.click('#sendMain');
      await until(function () { const a = DS.app; return a.syncOf(a.slots.sign) === 'ok' && a.syncOf(a.slots.selector) === 'ok'; }, null, 30000);
      const t = await app(function () {
        return { signId: window.hwSign.parsed.header.configId, selId: window.hwSel.parsed.header.configId, want: DS.app.configId,
          n: window.hwSign.parsed.header.count, toast: document.getElementById('toast').textContent };
      });
      assert.strictEqual(t.signId, t.want); assert.strictEqual(t.selId, t.want); assert.strictEqual(t.n, 7);
      assert.ok(/Sign and selector updated/.test(t.toast), t.toast);
    });

    await step('turning the real knob takes priority over the tunnel and the page follows', async function () {
      const want = await app(function () { const n = window.hwSel.parsed.header.count; return (window.hwSel.shown + 1) % n; });
      await app(function () { window.hwSel.turn(1); });
      await until(function (w) { return window.hwSign.current === w && window.hwSel.footer === 1; }, want);
      await until(function (w) { const a = DS.app; return a.slots.selector.dev.state.current === w && a.slots.sign.dev.state.current === w; }, want);
      await settle();
      const text = await page.textContent('#dev-sign [data-f="showing"]');
      assert.ok(text.indexOf((want + 1) + '. ') === 0, text);
    });

    await step('a device holding another list offers to load it', async function () {
      await page.click('#tabbtn-edit');
      await page.click('#statusList li:nth-child(1) .pick');
      await page.fill('#fLine0', 'Come in');
      await page.click('#tabbtn-devices');
      await until(function () { return !document.getElementById('diffNotice').hidden; });
      const text = await page.textContent('#diffNotice');
      assert.ok(/holds a different list/.test(text), text);
      await page.click('#diffNotice .btn:not(.ghost)');
      await until(function () { return DS.app.config.statuses[0].lines[0] === 'AVAILABLE'; });
      assert.strictEqual(await app(function () { return DS.app.syncOf(DS.app.slots.sign); }), 'ok');
    });

    await step('unplugging the selector falls back to the simulator for both', async function () {
      await app(function () { return window.hwSelLink.close(); });
      await until(function () { const a = DS.app; return a.slots.sign.mode === 'sim' && a.slots.selector.mode === 'sim'; });
      await until(function () { return !document.getElementById('knobCtl').hidden; });
    });

    await step('a directly connected sign is driven by the simulated knob', async function () {
      const s = await app(async function () {
        const a = DS.app, S = DS.sim, P = DS.pack;
        window.hwSign2 = new S.SimDevice(P.KIND_SIGN, { name: 'DoorSign-EEEE', refreshMs: 50 });
        window.hwSign2Link = S.simLink(window.hwSign2, { mtu: 180, latency: 1 });
        await a.adopt(window.hwSign2Link, 'usb');
        await a.sendAll({ quiet: true });
        return { sign: a.slots.sign.mode, sel: a.slots.selector.mode, ok: a.syncOf(a.slots.sign), cur: window.hwSign2.current };
      });
      assert.strictEqual(s.sign, 'usb'); assert.strictEqual(s.sel, 'sim'); assert.strictEqual(s.ok, 'ok');
      await until(function () { return DS.app.sims.selector.footer === 1; });
      const want = await app(function () { return (DS.app.sims.selector.shown + 1) % DS.app.config.statuses.length; });
      await page.click('#turnR');
      await until(function (w) { return window.hwSign2.current === w && DS.app.sims.selector.footer === 1; }, want);
      await app(function () { window.hwSign2.setBattery(9); });
      await until(function () { return /9%/.test(document.querySelector('#dev-sign [data-f="batt"]').textContent); });
      await page.click('#dev-sign [data-a="disconnect"]');
      await until(function () { return DS.app.slots.sign.mode === 'sim'; });
    });

    await step('a device that is not a sign or selector is refused', async function () {
      const r = await app(async function () {
        const junk = { label: 'junk', onData: null, onClose: null, write: function () { return Promise.resolve(); }, close: function () { if (junk.onClose) junk.onClose(); return Promise.resolve(); } };
        const slot = await DS.app.adopt(junk, 'usb');
        return { slot: slot, mode: DS.app.slots.sign.mode, toast: document.getElementById('toast').textContent };
      });
      assert.strictEqual(r.slot, null); assert.strictEqual(r.mode, 'sim');
      assert.ok(/did not answer/.test(r.toast), r.toast);
    });

    await step('diagnostics list both devices and the link log', async function () {
      await page.click('#diag summary');
      await page.click('#turnR');
      await until(function () { return /SET_STATUS/.test(document.getElementById('logBox').textContent); });
      const rows = await app(function () { return document.querySelectorAll('#diagInfo tr').length; });
      assert.ok(rows >= 9, 'rows ' + rows);
    });

    await step('phone layout: nothing wider than the screen', async function () {
      const phone = await (await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2 })).newPage();
      phone.on('pageerror', function (e) { problems.push('phone pageerror: ' + e.message); });
      await phone.goto(url);
      await phone.waitForFunction(function () { return document.documentElement.dataset.ready === '1'; });
      for (const t of ['edit', 'devices', 'settings']) {
        await phone.click('#tabbtn-' + t);
        await phone.waitForTimeout(150);
        const over = await phone.evaluate(function () { return document.documentElement.scrollWidth - document.documentElement.clientWidth; });
        assert.ok(over <= 0, t + ' tab overflows by ' + over + ' px');
      }
      await phone.close();
    });

    assert.deepStrictEqual(problems, [], 'console errors');
    console.log('\n' + passed + ' browser tests passed');
  } catch (e) {
    if (problems.length) console.log('page problems:\n' + problems.join('\n'));
    process.exitCode = 1;
  }
  await browser.close();
  srv.close();
})();
