/* The "pack": one binary blob per device holding every status, its light
 * colour and its pre-rendered screen image. The app builds it, the device
 * stores it and reads images out of it by offset. All integers little-endian.
 *
 * Header, 40 bytes
 *   0  char[4] "DSPK"
 *   4  u8  version (1)
 *   5  u8  kind: 1 sign, 2 selector
 *   6  u8  status count
 *   7  u8  default status index
 *   8  u32 config id (same value in the sign's and the selector's pack)
 *   12 u16 image width, 14 u16 image height
 *   16 u8  master brightness, 0..255
 *   17 u8  flags (0)
 *   18 u16 selector: pause before sending, ms
 *   20 u16 selector: seconds its light stays on after a change (0 = never on)
 *   22 u16 selector: seconds its screen stays on
 *   24 u8  sprite count
 *   25 u8  entry size (32)
 *   26 u16 header size (40)
 *   28 u32 sprite table offset
 *   32 u32 source JSON offset, 36 u32 source JSON length
 * Entry, 32 bytes each, straight after the header
 *   0  u8 r, g, b    light colour, sRGB
 *   3  u8 level      0..255, scales the colour
 *   4  u8 flags      bit 0: light on for this status
 *   8  u32 image offset, 12 u32 image length (encoded, see codec.js)
 *   16 char[16] name, NUL padded
 * Sprite table entry, 16 bytes
 *   0  u8 id, 2 u16 width, 4 u16 height,
 *   6  u16 y of the top edge (sprites are drawn centred left to right),
 *   8  u32 offset, 12 u32 length
 * Then the image and sprite data, then the source JSON (the editable
 * configuration, so the app can read a device back).
 */
(function (DS) {
  'use strict';

  const MAGIC = [0x44, 0x53, 0x50, 0x4B];
  const HEADER = 40;
  const ENTRY = 32;
  const SPRITE = 16;
  const KIND_SIGN = 1;
  const KIND_SELECTOR = 2;

  const SPRITE_ON_DOOR = 1;      // selector footer: sign has confirmed
  const SPRITE_SENDING = 2;      // selector footer: waiting for the sign
  const SPRITE_NO_LINK = 3;      // selector footer: sign not reachable
  const SPRITE_OUT_OF_SYNC = 4;  // selector footer: sign holds a different status list
  const SPRITE_LOW_BATT = 16;    // sign: badge drawn when its battery is low

  function nameBytes(text) {
    const enc = new TextEncoder().encode(text);
    let n = Math.min(enc.length, 15);
    while (n > 0 && (enc[n] & 0xC0) === 0x80) n--;   // do not cut a UTF-8 sequence
    return enc.subarray(0, n);
  }

  /* opts: { kind, cfg (normalised), configId, imgW, imgH,
   *         images: [Uint8Array encoded image per status],
   *         sprites: [{ id, w, h, y, data: Uint8Array encoded }] } */
  function build(opts) {
    const cfg = opts.cfg;
    const n = cfg.statuses.length;
    const sprites = opts.sprites || [];
    const src = new TextEncoder().encode(JSON.stringify(cfg));
    const tableOff = HEADER + n * ENTRY;
    let off = tableOff + sprites.length * SPRITE;
    const imgOff = [];
    for (let i = 0; i < n; i++) { imgOff.push(off); off += opts.images[i].length; }
    const sprOff = [];
    for (const s of sprites) { sprOff.push(off); off += s.data.length; }
    const srcOff = off;
    const total = off + src.length;

    const out = new Uint8Array(total);
    const dv = new DataView(out.buffer);
    out.set(MAGIC, 0);
    out[4] = 1;
    out[5] = opts.kind;
    out[6] = n;
    out[7] = cfg.defaultIndex;
    dv.setUint32(8, opts.configId >>> 0, true);
    dv.setUint16(12, opts.imgW, true);
    dv.setUint16(14, opts.imgH, true);
    out[16] = Math.round(cfg.brightness * 2.55);
    out[17] = 0;
    dv.setUint16(18, cfg.selector.sendDelayMs, true);
    dv.setUint16(20, cfg.selector.lightSecs, true);
    dv.setUint16(22, cfg.selector.screenSecs, true);
    out[24] = sprites.length;
    out[25] = ENTRY;
    dv.setUint16(26, HEADER, true);
    dv.setUint32(28, tableOff, true);
    dv.setUint32(32, srcOff, true);
    dv.setUint32(36, src.length, true);

    for (let i = 0; i < n; i++) {
      const s = cfg.statuses[i];
      const e = HEADER + i * ENTRY;
      const rgb = DS.model.hexToRgb(s.color);
      out[e] = rgb[0]; out[e + 1] = rgb[1]; out[e + 2] = rgb[2];
      out[e + 3] = Math.round(s.level * 2.55);
      out[e + 4] = s.lightOn && s.level > 0 ? 1 : 0;
      dv.setUint32(e + 8, imgOff[i], true);
      dv.setUint32(e + 12, opts.images[i].length, true);
      out.set(nameBytes(DS.model.labelFor(s)), e + 16);
      out.set(opts.images[i], imgOff[i]);
    }
    sprites.forEach(function (s, i) {
      const e = tableOff + i * SPRITE;
      out[e] = s.id;
      dv.setUint16(e + 2, s.w, true);
      dv.setUint16(e + 4, s.h, true);
      dv.setUint16(e + 6, s.y || 0, true);
      dv.setUint32(e + 8, sprOff[i], true);
      dv.setUint32(e + 12, s.data.length, true);
      out.set(s.data, sprOff[i]);
    });
    out.set(src, srcOff);
    return out;
  }

  function parseHeader(b) {
    if (b.length < HEADER) throw new Error('Pack: too short');
    for (let i = 0; i < 4; i++) if (b[i] !== MAGIC[i]) throw new Error('Pack: bad magic');
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const h = {
      version: b[4], kind: b[5], count: b[6], defaultIndex: b[7],
      configId: dv.getUint32(8, true), imgW: dv.getUint16(12, true), imgH: dv.getUint16(14, true),
      master: b[16], flags: b[17], sendDelayMs: dv.getUint16(18, true),
      lightSecs: dv.getUint16(20, true), screenSecs: dv.getUint16(22, true),
      spriteCount: b[24], entrySize: b[25], headerSize: dv.getUint16(26, true),
      spriteTableOff: dv.getUint32(28, true), srcOff: dv.getUint32(32, true),
      srcLen: dv.getUint32(36, true),
    };
    if (h.version !== 1) throw new Error('Pack: unsupported version ' + h.version);
    if (h.entrySize < ENTRY || h.headerSize < HEADER) throw new Error('Pack: bad sizes');
    return h;
  }

  // Full parse with bounds checks. Returns views into the same buffer.
  function parse(b) {
    const h = parseHeader(b);
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    function span(off, len, what) {
      if (off + len > b.length || off < h.headerSize) throw new Error('Pack: ' + what + ' out of range');
      return b.subarray(off, off + len);
    }
    const entries = [];
    for (let i = 0; i < h.count; i++) {
      const e = h.headerSize + i * h.entrySize;
      if (e + h.entrySize > b.length) throw new Error('Pack: entry table out of range');
      let end = e + 16;
      while (end < e + 32 && b[end] !== 0) end++;
      entries.push({
        r: b[e], g: b[e + 1], b: b[e + 2], level: b[e + 3], lightOn: (b[e + 4] & 1) === 1,
        image: span(dv.getUint32(e + 8, true), dv.getUint32(e + 12, true), 'image'),
        name: new TextDecoder().decode(b.subarray(e + 16, end)),
      });
    }
    const sprites = [];
    for (let i = 0; i < h.spriteCount; i++) {
      const e = h.spriteTableOff + i * SPRITE;
      if (e + SPRITE > b.length) throw new Error('Pack: sprite table out of range');
      sprites.push({
        id: b[e], w: dv.getUint16(e + 2, true), h: dv.getUint16(e + 4, true),
        y: dv.getUint16(e + 6, true),
        data: span(dv.getUint32(e + 8, true), dv.getUint32(e + 12, true), 'sprite'),
      });
    }
    let source = null;
    if (h.srcLen) {
      try { source = JSON.parse(new TextDecoder().decode(span(h.srcOff, h.srcLen, 'source'))); }
      catch (err) { source = null; }
    }
    return { header: h, entries: entries, sprites: sprites, source: source };
  }

  DS.pack = {
    build: build, parse: parse, parseHeader: parseHeader, HEADER: HEADER, ENTRY: ENTRY,
    KIND_SIGN: KIND_SIGN, KIND_SELECTOR: KIND_SELECTOR,
    SPRITE_ON_DOOR: SPRITE_ON_DOOR, SPRITE_SENDING: SPRITE_SENDING,
    SPRITE_NO_LINK: SPRITE_NO_LINK, SPRITE_OUT_OF_SYNC: SPRITE_OUT_OF_SYNC,
    SPRITE_LOW_BATT: SPRITE_LOW_BATT,
  };
})(globalThis.DS = globalThis.DS || {});
