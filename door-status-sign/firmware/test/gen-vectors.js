/* Writes firmware/test/vectors.txt: what the web app's simulated devices do,
 * recorded byte for byte, so the C++ firmware core can be checked against it
 * on a PC (see host_test.cpp).
 *
 *   node firmware/test/gen-vectors.js
 *
 * Line format
 *   # text                 comment
 *   I w h hex crc|FAIL     an encoded image and the CRC-32 of its decoded bits
 *   P hex                  a byte stream for the frame parser, followed by
 *   F type seq hex|-       ... each frame it must yield, then
 *   E                      ... end of that list
 *   T name                 a transcript against one fresh device
 *   K kind w h cap mtu name
 *   B mv pct               battery reading
 *   > hex                  bytes fed to the device
 *   < hex                  the next frame the device must send
 *   D crc                  CRC-32 of what the screen must show now
 *   L on r g b level master   what the light must be now
 *   S turn n | S press     the knob
 *   A ms                   let time pass
 *   X label v...           a checkpoint of the two-device scenario
 */
'use strict';
const fs = require('fs');
const path = require('path');
const JS = path.join(__dirname, '..', '..', 'webapp', 'js');
for (const f of ['codec', 'model', 'pack', 'protocol', 'simdevice']) require(path.join(JS, f + '.js'));
const DS = globalThis.DS;
const C = DS.codec, P = DS.proto, T = DS.proto.T, PK = DS.pack;

const lines = [];
const hex = (b) => (b && b.length ? C.hex(b) : '-');
const crcHex = (b) => C.crc32(b).toString(16).padStart(8, '0');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const u8 = (...a) => Uint8Array.from(a);

function fakeImage(w, h, seed) {
  const img = C.newImage(w, h);
  let s = seed;
  function rnd() { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }
  for (let k = 0; k < 14; k++) {
    const x0 = Math.floor(rnd() * w * 0.8), y0 = Math.floor(rnd() * h * 0.8);
    const bw = 8 + Math.floor(rnd() * w * 0.12), bh = 8 + Math.floor(rnd() * h * 0.3);
    const slant = rnd() < 0.5 ? 0 : (rnd() - 0.5);
    for (let y = y0; y < Math.min(h, y0 + bh); y++)
      for (let x = x0; x < Math.min(w, x0 + bw); x++) {
        const xx = Math.round(x + (y - y0) * slant);
        if (xx >= 0 && xx < w) C.setPixel(img, xx, y, 1);
      }
  }
  return img;
}

function config(n, tweak) {
  const cfg = DS.model.defaultConfig();
  cfg.statuses = cfg.statuses.slice(0, n);
  cfg.selector = { sendDelayMs: 300, lightSecs: 1, screenSecs: 3 };
  if (tweak) tweak(cfg);
  return DS.model.normalize(cfg);
}

function buildPack(kind, cfg, id, seed) {
  const sign = kind === PK.KIND_SIGN;
  const w = sign ? 800 : 240, h = sign ? 480 : 240;
  const images = cfg.statuses.map((s, i) => C.encodeImage(fakeImage(w, h, seed + i * 7)));
  const sprites = sign
    ? [{ id: PK.SPRITE_LOW_BATT, w: 160, h: 36, y: h - 36 - 10, data: C.encodeImage(fakeImage(160, 36, 91)) }]
    : [1, 2, 3, 4].map((sid) => ({ id: sid, w: 120, h: 22, y: 175, data: C.encodeImage(fakeImage(120, 22, 40 + sid)) }));
  return PK.build({ kind: kind, cfg: cfg, configId: id, imgW: w, imgH: h, images: images, sprites: sprites });
}

// ---------------------------------------------------------------- images
function imageVectors() {
  lines.push('# image coding');
  const cases = [[800, 480, 3], [240, 240, 5], [13, 7, 9], [120, 22, 11], [8, 1, 2]];
  for (const [w, h, seed] of cases) {
    const img = fakeImage(w, h, seed);
    lines.push(`I ${w} ${h} ${hex(C.encodeImage(img))} ${crcHex(img.data)}`);
  }
  const noise = C.newImage(64, 16);                      // does not compress: stored raw
  for (let i = 0; i < noise.data.length; i++) noise.data[i] = (i * 73 + 41) & 0xFF;
  lines.push(`I 64 16 ${hex(C.encodeImage(noise))} ${crcHex(noise.data)}`);
  const good = C.encodeImage(fakeImage(40, 10, 4));
  const bad = [
    good.subarray(0, good.length - 3),                   // short
    u8(1, 0x05, 1, 2),                                   // literal runs off the end
    u8(1, 0x81),                                         // run with no value
    u8(7, 0, 0),                                         // unknown method
    u8(0, 1, 2, 3),                                      // raw, wrong length
    u8(1, 0x81, 0xFF, 0x81, 0xFF, 0x81, 0xFF, 0x81, 0xFF, 0x81, 0xFF, 0x81, 0xFF, 0x81, 0xFF, 0x81, 0xFF,
      0x81, 0xFF, 0x81, 0xFF, 0x81, 0xFF, 0x81, 0xFF, 0x81, 0xFF, 0x81, 0xFF, 0x81, 0xFF, 0x81, 0xFF,
      0x81, 0xFF, 0x81, 0xFF, 0x81, 0xFF, 0x81, 0xFF, 0x81, 0xFF, 0x81, 0xFF, 0x81, 0xFF, 0x81, 0xFF, 0x81, 0xFF, 0x81, 0xFF), // too long
    new Uint8Array(0),
  ];
  for (const b of bad) {
    let res = 'FAIL';
    try { res = crcHex(C.decodeImage(b, 40, 10).data); } catch (e) { res = 'FAIL'; }
    lines.push(`I 40 10 ${hex(b)} ${res}`);
  }
}

// ---------------------------------------------------------------- frames
function frameVectors() {
  lines.push('# frame parser');
  const parts = [];
  const big = new Uint8Array(240);
  for (let i = 0; i < big.length; i++) big[i] = (i * 5 + 1) & 0xFF;
  const good = P.encodeFrame(T.SET_STATUS, 9, u8(3));
  const corrupt = good.slice(); corrupt[6] ^= 0x40;
  const tooLong = P.encodeFrame(T.PACK_DATA, 1, new Uint8Array(400));   // more than a device accepts
  parts.push(u8(0x00, 0xD5, 0x11, 0xD5), P.encodeFrame(T.HELLO, 1, null), u8(0xD5, 0x5A), corrupt,
    P.encodeFrame(T.PACK_DATA, 2, big), u8(0xD5, 0x5A, 0x01, 0x00, 0x33), good, tooLong,
    P.encodeFrame(T.GET_STATE, 255, null), u8(0xD5), P.encodeFrame(0xC2, 0, u8(1, 2, 3, 4)));
  const total = parts.reduce((n, p) => n + p.length, 0);
  const stream = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { stream.set(p, o); o += p.length; }
  // The app-side parser accepts longer frames than a device does; a device
  // must skip the 400-byte one, so expect what a 240-byte-limit parser yields.
  const frames = new P.FrameParser().push(stream).filter((f) => f.payload.length <= 240);
  lines.push('P ' + hex(stream));
  for (const f of frames) lines.push(`F ${f.type} ${f.seq} ${hex(f.payload)}`);
  lines.push('E');
}

// ------------------------------------------------- one device, recorded
function Recorder(kind, mtu, name) {
  const sign = kind === PK.KIND_SIGN;
  const dev = new DS.sim.SimDevice(kind, { name: name, refreshMs: 0 });
  const link = { id: 'rec', mtu: mtu, maxPayload: 240, send: (b) => lines.push('< ' + hex(b)) };
  dev.attach(link);
  lines.push(`K ${sign ? 'sign' : 'selector'} ${dev.imgW} ${dev.imgH} ${dev.capacity} ${mtu} ${name}`);
  lines.push(`B ${dev.battMv} ${dev.battPct}`);
  let seq = 0;
  const self = {
    dev: dev,
    raw(bytes) { lines.push('> ' + hex(bytes)); dev.onBytes(bytes, link); },
    req(type, payload) { seq = seq >= 250 ? 1 : seq + 1; self.raw(P.encodeFrame(type, seq, payload || null)); },
    upload(pack, opts) {
      opts = opts || {};
      const begin = new Uint8Array(12);
      P.putU32(begin, 0, pack.length);
      P.putU32(begin, 4, opts.crc === undefined ? C.crc32(pack) : opts.crc);
      self.req(T.PACK_BEGIN, begin);
      const step = 236;
      for (let off = 0, k = 0; off < pack.length; off += step, k++) {
        const n = Math.min(step, pack.length - off);
        const p = new Uint8Array(4 + n);
        P.putU32(p, 0, off);
        p.set(pack.subarray(off, off + n), 4);
        self.req(T.PACK_DATA, p);
        if (opts.repeats && k === 2) {
          self.req(T.PACK_DATA, p);                       // the same piece again: ignored, same answer
          const ahead = p.slice(); P.putU32(ahead, 0, off + 5000);
          self.req(T.PACK_DATA, ahead);                   // a piece from further on: ignored
        }
      }
      if (!opts.noEnd) self.req(T.PACK_END);
    },
    async screen() { await sleep(8); const s = dev.screen(); lines.push('D ' + (s ? crcHex(s.data) : 'none')); },
    light() { const l = dev.lightNow(); lines.push(`L ${l.on ? 1 : 0} ${l.r} ${l.g} ${l.b} ${l.level} ${l.master}`); },
    battery(mv, pct) { dev.battMv = mv; dev.battPct = pct; lines.push(`B ${mv} ${pct}`); },
    async pass(ms) { lines.push('A ' + ms); await sleep(ms + 40); },
  };
  return self;
}

async function signTranscript(packs) {
  lines.push('T sign');
  const r = Recorder(PK.KIND_SIGN, 180, 'DoorSign-SIM');
  r.req(T.HELLO); r.req(T.GET_STATE);
  r.req(T.SET_STATUS, u8(0)); r.req(T.PACK_READ, u8(0, 0, 0, 0, 16, 0));
  const hello = P.encodeFrame(T.HELLO, 77, null);                       // noise, then a frame in two pieces
  r.raw(u8(0x12, 0xD5, 0x00, 0x5A)); r.raw(hello.subarray(0, 3)); r.raw(hello.subarray(3));
  const tooBig = new Uint8Array(12); P.putU32(tooBig, 0, r.dev.capacity + 1); r.req(T.PACK_BEGIN, tooBig);
  const tooSmall = new Uint8Array(12); P.putU32(tooSmall, 0, 39); r.req(T.PACK_BEGIN, tooSmall);
  r.req(T.PACK_BEGIN, u8(1, 2, 3));
  r.req(T.PACK_DATA, u8(0, 0, 0, 0, 1)); r.req(T.PACK_END);
  r.upload(packs.signA, { repeats: true });
  await r.screen(); r.light(); r.req(T.GET_STATE);
  r.req(T.SET_STATUS, u8(3)); await r.screen(); r.light();
  r.req(T.SET_STATUS, u8(99)); r.req(T.SET_STATUS, null);
  r.req(T.PREVIEW_LIGHT, u8(10, 200, 30, 128, 1, 0)); r.light(); r.req(T.GET_STATE);
  await r.pass(1100); r.light();
  r.req(T.PREVIEW_LIGHT, u8(1, 2, 3)); r.req(T.PREVIEW_LIGHT, u8(9, 9, 9, 9, 60, 0)); r.light();
  r.req(T.PREVIEW_LIGHT, u8(0, 0, 0, 0, 0, 0)); r.light();
  r.req(T.IDENTIFY); r.light(); await r.pass(1600); r.light();
  const size = packs.signA.length;
  const rd = (off, n) => { const p = new Uint8Array(6); P.putU32(p, 0, off); P.putU16(p, 4, n); r.req(T.PACK_READ, p); };
  rd(0, 40); rd(40, 1000); rd(size - 7, 200); rd(size, 10); r.req(T.PACK_READ, u8(0, 0));
  r.upload(packs.selA);                                                 // a selector's pack: refused, old one kept
  r.req(T.GET_STATE); await r.screen();
  r.upload(packs.signA, { crc: 0x12345678 });                           // wrong checksum
  r.upload(packs.signA, { noEnd: true }); r.req(T.GET_STATE);
  const cut = packs.signA.slice(0, 600);                                // valid checksum, broken structure
  r.upload(cut);
  r.req(T.RELAY_OPEN); r.req(T.RELAY_DATA, u8(1, 2, 3)); r.req(T.RELAY_CLOSE); r.req(0x55, u8(1));
  r.battery(3400, 10);
  r.req(T.SET_STATUS, u8(1)); await r.screen();
  r.battery(3900, 70);
  r.upload(packs.signB); await r.screen(); r.light();                   // 3 statuses: status 1 still exists, kept
  r.req(T.SET_STATUS, u8(2)); await r.screen();
  r.upload(packs.signC); await r.screen(); r.req(T.GET_STATE);          // 1 status: falls back to the power-up one
}

async function selectorTranscript(packs) {
  lines.push('T selector');
  const r = Recorder(PK.KIND_SELECTOR, 20, 'DoorSel-SIM');
  const knob = async (n) => { lines.push('S turn ' + n); r.dev.turn(n); };
  r.req(T.HELLO); r.req(T.GET_STATE);
  await knob(1);
  lines.push('S press'); r.dev.press();
  r.req(T.SET_STATUS, u8(0));
  r.upload(packs.signA);                                                // a sign's pack: refused
  r.upload(packs.selA);
  await r.screen(); r.light(); r.req(T.GET_STATE);
  await knob(2); await r.screen(); r.light(); r.req(T.GET_STATE);
  await r.pass(340); await r.screen();
  await knob(-3); await knob(1); await r.screen();                      // wraps round the list
  await r.pass(340); await r.screen();
  lines.push('S press'); r.dev.press(); await r.screen();
  r.req(T.SET_STATUS, u8(4)); await r.screen(); r.light();
  await r.pass(1400); r.light(); r.req(T.GET_STATE);                    // its light has timed out
  r.req(T.RELAY_OPEN); r.req(T.RELAY_DATA, u8(1, 2, 3)); r.req(T.RELAY_CLOSE);
  r.req(T.IDENTIFY); r.light();
  const rd = new Uint8Array(6); P.putU32(rd, 0, 100); P.putU16(rd, 4, 5000); r.req(T.PACK_READ, rd);
  r.upload(packs.selB); await r.screen(); r.req(T.GET_STATE);           // 3 statuses: 4 is gone, back to the power-up one
}

// --------------------------------------- selector and sign together
async function scenario(packs) {
  lines.push('# selector and sign together');
  const sign = new DS.sim.SimDevice(PK.KIND_SIGN, { refreshMs: 0 });
  const sel = new DS.sim.SimDevice(PK.KIND_SELECTOR, {});
  const appSign = new P.Device(DS.sim.simLink(sign, { mtu: 180, latency: 1 }));
  const appSel = new P.Device(DS.sim.simLink(sel, { mtu: 20, latency: 1 }));
  await appSign.hello(); await appSel.hello();
  const check = async (label, wait) => {
    await sleep(wait || 160);
    const a = sel.screen(), b = sign.screen();
    lines.push(`X ${label} ${sel.shown} ${sel.footer} ${sel.synced} ${sel.sign ? 1 : 0} ${sign.current} ` +
      `${a ? crcHex(a.data) : 'none'} ${b ? crcHex(b.data) : 'none'}`);
  };
  const turn = 300 + 260;
  sel.linkTo(sign); await check('linked-empty');
  await appSign.upload(packs.signA, packs.idA); await check('sign-loaded');
  await appSel.upload(packs.selA, packs.idA); await check('both-loaded');
  sel.turn(2); await check('turn-shown-not-sent', 60); await check('turn-sent', turn);
  sel.turn(-3); await check('wrapped', turn);
  sel.turn(1); sel.turn(1); sel.press(); await check('press-sends-at-once');
  await appSign.setStatus(4); await check('sign-set-by-app-selector-follows');
  sel.linkTo(null); await check('link-lost');
  sel.turn(1); await check('no-link', turn);
  sel.linkTo(sign); await check('relinked-choice-resent', 260);
  await appSign.upload(packs.signB, packs.idB); await check('sign-has-another-list');
  sel.turn(1); await check('out-of-sync', turn);
  const via = new P.Device(appSel.openRelay(), { seqMin: 128, seqMax: 254 });
  const info = await via.hello();
  lines.push(`X relay-hello ${info.kind} ${info.imgW} ${info.imgH}`);
  await via.upload(packs.signA, packs.idA); await check('sign-reloaded-through-the-selector');
  await via.setStatus(2); await check('set-through-the-selector');
  sel.turn(1); await check('knob-closes-the-tunnel', turn);
  lines.push(`X tunnel-open ${appSel.relay && appSel.relay.isOpen ? 1 : 0}`);
  await via.setStatus(0); await check('tunnel-reopens');
  sign.battPct = 10; sign.battMv = 3400; await check('sign-battery-low');
  await appSel.close(); await appSign.close();
}

(async function main() {
  const cfgA = config(6), cfgB = config(3, (c) => { c.brightness = 35; }), cfgC = config(1);
  const idA = 0x1A2B3C4D, idB = 0x0BADF00D, idC = 0x00000C01;
  const packs = {
    idA: idA, idB: idB,
    signA: buildPack(PK.KIND_SIGN, cfgA, idA, 100), selA: buildPack(PK.KIND_SELECTOR, cfgA, idA, 200),
    signB: buildPack(PK.KIND_SIGN, cfgB, idB, 300), selB: buildPack(PK.KIND_SELECTOR, cfgB, idB, 400),
    signC: buildPack(PK.KIND_SIGN, cfgC, idC, 500),
  };
  lines.push('# Generated by gen-vectors.js from webapp/js. Do not edit.');
  imageVectors();
  frameVectors();
  lines.push('# packs for the two-device scenario');
  for (const k of ['signA', 'selA', 'signB']) lines.push(`Z ${k} ${hex(packs[k])}`);
  await signTranscript(packs);
  await selectorTranscript(packs);
  await scenario(packs);
  fs.writeFileSync(path.join(__dirname, 'vectors.txt'), lines.join('\n') + '\n');
  console.log('vectors.txt: ' + lines.length + ' lines');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
