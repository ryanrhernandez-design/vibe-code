/* Node tests for the parts that need no browser: checksums, image coding,
 * pack building and parsing, framing, and a full upload to simulated devices.
 * Run: node test/node-test.js */
'use strict';
const assert = require('assert');
const path = require('path');
for (const f of ['codec', 'model', 'pack', 'protocol', 'simdevice']) require(path.join(__dirname, '..', 'js', f + '.js'));
const DS = globalThis.DS;
let passed = 0;
function ok(name, fn) { const r = fn(); if (r && r.then) return r.then(() => { passed++; console.log('ok  ' + name); }); passed++; console.log('ok  ' + name); }

// A deterministic stand-in for rendered text: blocks and diagonal strokes.
function fakeImage(w, h, seed) {
  const img = DS.codec.newImage(w, h);
  let s = seed;
  function rnd() { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }
  for (let k = 0; k < 14; k++) {
    const x0 = Math.floor(rnd() * w * 0.8), y0 = Math.floor(rnd() * h * 0.8);
    const bw = 8 + Math.floor(rnd() * w * 0.12), bh = 8 + Math.floor(rnd() * h * 0.3);
    const slant = rnd() < 0.5 ? 0 : (rnd() - 0.5);
    for (let y = y0; y < Math.min(h, y0 + bh); y++)
      for (let x = x0; x < Math.min(w, x0 + bw); x++) {
        const xx = Math.round(x + (y - y0) * slant);
        if (xx >= 0 && xx < w) DS.codec.setPixel(img, xx, y, 1);
      }
  }
  return img;
}
function same(a, b) { return a.length === b.length && a.every((v, i) => v === b[i]); }

(async function () {
  ok('crc16 and crc32 match the standard check values', () => {
    const s = new TextEncoder().encode('123456789');
    assert.strictEqual(DS.codec.crc16(s), 0x29B1);
    assert.strictEqual(DS.codec.crc32(s), 0xCBF43926);
  });

  ok('PackBits round-trips awkward inputs', () => {
    const cases = [[], [7], [0, 0], [0, 0, 0], Array(127).fill(5), Array(128).fill(5), Array(129).fill(5),
      Array(300).fill(0), [1, 2, 3, 3, 3, 4, 5, 5, 6], Array.from({ length: 400 }, (_, i) => i & 0xFF),
      Array.from({ length: 1000 }, (_, i) => (i % 7 === 0 ? 9 : 0))];
    for (const c of cases) {
      const src = Uint8Array.from(c);
      const enc = DS.codec.packBitsEncode(src);
      assert.ok(same(DS.codec.packBitsDecode(enc, src.length), src));
      assert.ok(!Array.from(enc).some((v, i) => false));
    }
  });

  ok('images round-trip at both display sizes, and compress', () => {
    for (const [w, h] of [[800, 480], [240, 240], [280, 280], [13, 7]]) {
      for (let seed = 1; seed < 6; seed++) {
        const img = fakeImage(w, h, seed * 77);
        const enc = DS.codec.encodeImage(img);
        const dec = DS.codec.decodeImage(enc, w, h);
        assert.ok(same(dec.data, img.data), 'round trip ' + w + 'x' + h);
        if (w === 800) assert.ok(enc.length < img.data.length / 4, 'compresses: ' + enc.length);
      }
    }
    const blank = DS.codec.newImage(800, 480);
    assert.ok(DS.codec.encodeImage(blank).length < 800);
  });

  ok('frame parser survives fragmentation and garbage', () => {
    const P = DS.proto;
    const frames = [P.encodeFrame(1, 1, null), P.encodeFrame(5, 2, Uint8Array.from({ length: 300 }, (_, i) => i)),
      P.encodeFrame(0x80, 3, Uint8Array.of(0xD5, 0x5A, 0xD5))];
    let stream = [0x00, 0xD5, 0x11, 0xD5, 0x5A, 0xFF];
    for (const f of frames) stream = stream.concat(Array.from(f), [0xD5]);
    const corrupt = Array.from(P.encodeFrame(2, 9, Uint8Array.of(1, 2, 3)));
    corrupt[7] ^= 0x40;
    stream = stream.concat(corrupt, Array.from(P.encodeFrame(2, 10, Uint8Array.of(4))));
    for (const chunk of [1, 3, 20, 1000]) {
      const parser = new P.FrameParser();
      const got = [];
      for (let o = 0; o < stream.length; o += chunk) got.push(...parser.push(Uint8Array.from(stream.slice(o, o + chunk))));
      assert.deepStrictEqual(got.map(f => f.seq), [1, 2, 3, 10], 'chunk ' + chunk);
      assert.strictEqual(got[1].payload.length, 300);
    }
  });

  const cfg = DS.model.normalize(DS.model.defaultConfig());
  const cid = DS.model.configId(cfg);
  function makePack(kind, w, h) {
    const images = cfg.statuses.map((s, i) => DS.codec.encodeImage(fakeImage(w, h, i + 3)));
    const spr = fakeImage(120, 20, 99);
    return DS.pack.build({ kind, cfg, configId: cid, imgW: w, imgH: h, images,
      sprites: [{ id: DS.pack.SPRITE_ON_DOOR, w: 120, h: 20, y: 176, data: DS.codec.encodeImage(spr) }] });
  }

  ok('config id is stable and ignores editor-only ids', () => {
    const again = JSON.parse(JSON.stringify(cfg));
    again.statuses.forEach(s => { s.id = 'x' + Math.random(); });
    assert.strictEqual(DS.model.configId(again), cid);
    again.statuses[0].color = '#000001';
    assert.notStrictEqual(DS.model.configId(again), cid);
  });

  ok('normalize repairs hostile input', () => {
    const bad = DS.model.normalize({ brightness: 9999, statuses: [{ lines: 'x', color: 'red', level: -4 }, null, 7],
      selector: { sendDelayMs: 1 }, defaultIndex: 50 });
    assert.strictEqual(bad.brightness, 100);
    assert.strictEqual(bad.statuses.length, 1);
    assert.strictEqual(bad.statuses[0].color, '#FFFFFF');
    assert.strictEqual(bad.statuses[0].level, 0);
    assert.strictEqual(bad.selector.sendDelayMs, 200);
    assert.strictEqual(bad.defaultIndex, 0);
    assert.strictEqual(DS.model.normalize({ statuses: Array(40).fill({ lines: ['A'] }) }).statuses.length, 16);
  });

  ok('pack builds and parses back', () => {
    const pack = makePack(DS.pack.KIND_SIGN, 800, 480);
    const p = DS.pack.parse(pack);
    assert.strictEqual(p.header.count, cfg.statuses.length);
    assert.strictEqual(p.header.configId, cid);
    assert.strictEqual(p.entries[2].name, 'IN A MEETING');
    assert.deepStrictEqual([p.entries[2].r, p.entries[2].g, p.entries[2].b], [0xFF, 0x30, 0x26]);
    assert.strictEqual(p.entries[5].lightOn, false);
    assert.strictEqual(p.sprites[0].id, DS.pack.SPRITE_ON_DOOR);
    assert.strictEqual(p.sprites[0].y, 176);
    assert.deepStrictEqual(p.source.statuses.map(s => s.lines), cfg.statuses.map(s => s.lines));
    assert.ok(same(DS.codec.decodeImage(p.entries[1].image, 800, 480).data, fakeImage(800, 480, 4).data));
    assert.throws(() => DS.pack.parse(pack.subarray(0, 100)));
    const broken = pack.slice(); broken[0] = 0;
    assert.throws(() => DS.pack.parse(broken));
  });

  await ok('upload to simulated sign and selector, then drive them', async () => {
    const sign = new DS.sim.SimDevice(DS.pack.KIND_SIGN);
    const sel = new DS.sim.SimDevice(DS.pack.KIND_SELECTOR);
    sel.linkTo(sign);
    const dSign = new DS.proto.Device(DS.sim.simLink(sign, { mtu: 23 }));     // worst-case small MTU
    const dSel = new DS.proto.Device(DS.sim.simLink(sel, { mtu: 180 }));
    const iSign = await dSign.hello(), iSel = await dSel.hello();
    assert.strictEqual(iSign.kind, 1); assert.strictEqual(iSel.kind, 2);
    assert.strictEqual(iSign.imgW, 800); assert.strictEqual(iSel.imgW, 240);
    assert.strictEqual((await dSign.getState()).packValid, false);
    await assert.rejects(dSign.setStatus(0), e => e.nak === 3);

    const packSign = makePack(1, 800, 480), packSel = makePack(2, 240, 240);
    let last = 0;
    const st = await dSign.upload(packSign, cid, (a, b) => { assert.ok(a > last && a <= b); last = a; });
    assert.strictEqual(last, packSign.length);
    assert.ok(st.packValid); assert.strictEqual(st.configId, cid); assert.strictEqual(st.current, 0);
    await dSel.upload(packSel, cid);

    // wrong-kind and corrupt packs are refused and the old one is kept
    await assert.rejects(dSign.upload(packSel, cid), e => e.nak === 9);
    const evil = packSign.slice(); evil[60] ^= 1;
    const dv = new Uint8Array(12);
    DS.proto.putU32(dv, 0, evil.length); DS.proto.putU32(dv, 4, DS.codec.crc32(packSign)); DS.proto.putU32(dv, 8, cid);
    await dSign.client.request(DS.proto.T.PACK_BEGIN, dv);
    for (let o = 0; o < evil.length; o += 16) {
      const p = new Uint8Array(4 + Math.min(16, evil.length - o));
      DS.proto.putU32(p, 0, o); p.set(evil.subarray(o, o + 16), 4);
      await dSign.client.request(DS.proto.T.PACK_DATA, p);
    }
    await assert.rejects(dSign.client.request(DS.proto.T.PACK_END), e => e.nak === 6);
    assert.strictEqual((await dSign.getState()).configId, cid);

    // read-back returns the same bytes
    assert.ok(same(await dSign.readPack(), packSign));

    // the app sets a status on the sign; the selector follows
    await dSign.setStatus(2);
    await new Promise(r => setTimeout(r, 1100));
    assert.strictEqual(sign.current, 2);
    assert.ok(same(sign.display.data, fakeImage(800, 480, 5).data));
    assert.strictEqual(sel.shown, 2);

    // the knob: two clicks on, wait for the pause, sign follows
    sel.turn(1); sel.turn(1);
    assert.strictEqual(sel.shown, 4);
    assert.strictEqual(sel.footer, DS.sim.FOOTER.SENDING);
    assert.strictEqual(sign.current, 2);
    await new Promise(r => setTimeout(r, cfg.selector.sendDelayMs + 400));
    assert.strictEqual(sign.current, 4);
    assert.strictEqual(sel.footer, DS.sim.FOOTER.ON_DOOR);
    sel.turn(3);                      // wraps: 4 -> 1 of 6
    assert.strictEqual(sel.shown, 1);
    sel.press();                      // press sends at once
    await new Promise(r => setTimeout(r, 300));
    assert.strictEqual(sign.current, 1);

    // different configurations: the selector must not send an index
    const cfg2 = JSON.parse(JSON.stringify(cfg)); cfg2.statuses.reverse();
    const cid2 = DS.model.configId(cfg2);
    const images = cfg2.statuses.map((s, i) => DS.codec.encodeImage(fakeImage(800, 480, i + 30)));
    await dSign.upload(DS.pack.build({ kind: 1, cfg: DS.model.normalize(cfg2), configId: cid2, imgW: 800, imgH: 480, images }), cid2);
    const before = sign.current;
    sel.turn(1); sel.press();
    await new Promise(r => setTimeout(r, 300));
    assert.strictEqual(sel.footer, DS.sim.FOOTER.OUT_OF_SYNC);
    assert.strictEqual(sign.current, before);
    assert.strictEqual((await dSel.getState()).synced, 0);

    // no link at all
    sel.linkTo(null);
    sel.turn(1); sel.press();
    await new Promise(r => setTimeout(r, 100));
    assert.strictEqual(sel.footer, DS.sim.FOOTER.NO_LINK);
    await dSign.close(); await dSel.close();
  });

  await ok('the footer sprite is drawn over the selector screen at its stored position', async () => {
    const sel = new DS.sim.SimDevice(DS.pack.KIND_SELECTOR);
    const d = new DS.proto.Device(DS.sim.simLink(sel, { mtu: 100 }));
    await d.hello();
    await d.upload(makePack(DS.pack.KIND_SELECTOR, 240, 240), cid);
    await new Promise(r => setTimeout(r, 60));
    assert.strictEqual(sel.footer, DS.sim.FOOTER.NO_LINK);           // no sign linked: nothing to draw (pack has sprite 1 only)
    assert.strictEqual(sel.screen(), sel.display);
    sel.footer = DS.sim.FOOTER.ON_DOOR;
    const scr = sel.screen();
    const spr = fakeImage(120, 20, 99);
    let ok2 = true;
    for (let y = 0; y < 20; y++) for (let x = 0; x < 120; x++) {
      if (DS.codec.getPixel(scr, 60 + x, 176 + y) !== DS.codec.getPixel(spr, x, y)) ok2 = false;
    }
    assert.ok(ok2, 'sprite pixels at (60,176)');
    assert.strictEqual(DS.codec.getPixel(scr, 5, 5), DS.codec.getPixel(sel.display, 5, 5));
    const st = await d.getState();
    assert.strictEqual(st.aux, DS.sim.FOOTER.ON_DOOR);
    assert.strictEqual(st.link, 0);
    await d.close();
  });

  await ok('the app reaches the sign through a selector relay, and the knob takes priority', async () => {
    const sign = new DS.sim.SimDevice(DS.pack.KIND_SIGN, { refreshMs: 5 });
    const sel = new DS.sim.SimDevice(DS.pack.KIND_SELECTOR);
    const dSel = new DS.proto.Device(DS.sim.simLink(sel, { mtu: 20, maxPayload: 64, latency: 1 }));
    await dSel.hello();
    // no sign linked yet: the relay is refused with "not connected to the sign"
    const early = new DS.proto.Device(dSel.openRelay(), { seqMin: 128, seqMax: 254 });
    await assert.rejects(early.hello(), e => e.nak === 10);
    sel.linkTo(sign);
    assert.strictEqual((await dSel.getState()).link, 1);
    const dSign = new DS.proto.Device(dSel.openRelay(), { seqMin: 128, seqMax: 254 });
    const info = await dSign.hello();
    assert.strictEqual(info.kind, DS.pack.KIND_SIGN);
    assert.strictEqual(info.name, 'DoorSign-SIM');
    const packSign = makePack(DS.pack.KIND_SIGN, 800, 480);
    let st = await dSign.upload(packSign, cid);
    assert.strictEqual(st.packValid, true);
    assert.strictEqual(st.configId, cid);
    assert.ok(same(sign.pack, packSign), 'the sign holds the exact pack sent through the relay');
    const src = await dSign.readSource();
    assert.strictEqual(src.header.configId, cid);
    assert.strictEqual(DS.model.configId(DS.model.normalize(src.source)), cid);
    await dSel.upload(makePack(DS.pack.KIND_SELECTOR, 240, 240), cid);
    await new Promise(r => setTimeout(r, 120));
    assert.strictEqual(sel.footer, DS.sim.FOOTER.ON_DOOR);
    // tunnel open, then the knob is used: the selector closes the tunnel and sends its own choice
    await dSign.getState();
    assert.ok(sel.relayLink, 'tunnel open');
    sel.turn(2); sel.press();
    await new Promise(r => setTimeout(r, 150));
    assert.strictEqual(sel.relayLink, null);
    assert.strictEqual(sign.current, 2);
    assert.strictEqual(sel.footer, DS.sim.FOOTER.ON_DOOR);
    st = await dSign.getState();                     // the next request reopens the tunnel
    assert.strictEqual(st.current, 2);
    // every relayed request used the reserved sequence range
    assert.ok(dSign.client.seq >= 128 && dSign.client.seq <= 254);
    assert.ok(sel.sign.client.seq >= 1 && sel.sign.client.seq <= 127);
    // closing the selector link closes the relayed sign too
    let closed = false;
    dSign.onClose = () => { closed = true; };
    await dSel.close();
    assert.strictEqual(closed, true);
    await assert.rejects(dSign.getState());
  });

  await ok('sequence numbers wrap inside their range', async () => {
    const sign = new DS.sim.SimDevice(DS.pack.KIND_SIGN);
    const d = new DS.proto.Device(DS.sim.simLink(sign, { latency: 0 }), { seqMin: 250, seqMax: 252 });
    const seen = [];
    d.client.onLog = (dir, f) => { if (dir === 'tx') seen.push(f.seq); };
    for (let i = 0; i < 5; i++) await d.hello();
    assert.deepStrictEqual(seen, [250, 251, 252, 250, 251]);
    await d.close();
  });

  console.log('\n' + passed + ' tests passed');
})().catch(e => { console.error('FAILED:', e); process.exit(1); });
