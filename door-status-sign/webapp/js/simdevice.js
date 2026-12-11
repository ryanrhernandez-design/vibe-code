/* Simulated sign and selector. They implement the device side of the
 * protocol in the same way as the firmware (firmware/libraries/DoorSignCore), so the whole app
 * can be used and tested with no hardware: the pack is uploaded, checked,
 * stored, and the screens shown in the preview are decoded from it.
 */
(function (DS) {
  'use strict';

  const T = DS.proto.T;
  const NAK = { UNKNOWN: 1, BAD_ARG: 2, NO_PACK: 3, TOO_BIG: 4, BAD_OFFSET: 5, CRC: 6, STORAGE: 7, BUSY: 8, BAD_PACK: 9, NO_SIGN: 10 };
  const FOOTER = { NONE: 0, ON_DOOR: 1, SENDING: 2, NO_LINK: 3, OUT_OF_SYNC: 4 };
  const LOW_BATT_PCT = 15;

  /* One end-to-end byte pipe. `host` is a transport for DS.proto.Device;
   * the device end calls back into a SimDevice. Writes are split into
   * `mtu`-sized pieces and delivered asynchronously, like a radio link. */
  function simLink(device, opts) {
    opts = opts || {};
    const mtu = opts.mtu || 180;
    const latency = opts.latency === undefined ? 4 : opts.latency;
    let open = true;
    const link = {
      id: Math.random().toString(36).slice(2, 8),
      mtu: mtu,
      maxPayload: opts.maxPayload || Math.min(mtu, 240),
      send: function (bytes) {            // device -> host
        for (let o = 0; o < bytes.length; o += mtu) {
          const piece = bytes.slice(o, o + mtu);
          setTimeout(function () { if (open && host.onData) host.onData(piece); }, latency);
        }
      },
    };
    const host = {
      label: 'simulator',
      onData: null, onClose: null,
      setChunk: function () {},
      write: function (bytes) {
        if (!open) return Promise.reject(new Error('Not connected'));
        return new Promise(function (resolve) {
          let left = Math.ceil(bytes.length / mtu);
          if (!left) { resolve(); return; }
          for (let o = 0; o < bytes.length; o += mtu) {
            const piece = bytes.slice(o, o + mtu);
            setTimeout(function () {
              if (open) device.onBytes(piece, link);
              if (--left === 0) resolve();
            }, latency);
          }
        });
      },
      close: function () {
        if (!open) return Promise.resolve();
        open = false;
        device.detach(link);
        if (host.onClose) host.onClose();
        return Promise.resolve();
      },
    };
    device.attach(link);
    return host;
  }

  function SimDevice(kind, opts) {
    opts = opts || {};
    this.kind = kind;
    this.name = opts.name || (kind === DS.pack.KIND_SIGN ? 'DoorSign-SIM' : 'DoorSel-SIM');
    this.imgW = opts.imgW || (kind === DS.pack.KIND_SIGN ? 800 : 240);
    this.imgH = opts.imgH || (kind === DS.pack.KIND_SIGN ? 480 : 240);
    this.capacity = opts.capacity || 480 * 1024;
    this.refreshMs = opts.refreshMs === undefined ? 900 : opts.refreshMs;
    this.maxStatuses = 16;
    this.links = [];
    this.parsers = {};
    this.pack = null;          // stored, verified pack (Uint8Array)
    this.parsed = null;        // DS.pack.parse(pack)
    this.sprites = {};         // decoded sprites by id
    this.rx = null;            // upload in progress: { size, crc, buf, next }
    this.current = 0xFF;
    this.battMv = 3920;
    this.battPct = 74;
    this.preview = null;       // { r, g, b, level, until }
    this.identifyUntil = 0;
    this.refreshUntil = 0;     // sign: e-paper refresh in progress
    this.display = null;       // decoded 1-bit status image now on the screen
    // selector only
    this.shown = 0xFF;         // what the knob points at
    this.footer = FOOTER.NONE;
    this.synced = 0xFF;
    this.sign = null;          // DS.proto.Device to the sign
    this.ownsSign = false;
    this.relayLink = null;     // host link that has the tunnel to the sign open
    this.sendTimer = null;
    this.awakeUntil = 0;
    this.lightUntil = 0;
    this.sending = false;
    this.sleepTimer = null;
    this.onChange = null;      // UI hook
  }

  SimDevice.prototype.attach = function (link) {
    this.links.push(link);
    this.parsers[link.id] = new DS.proto.FrameParser();
  };
  SimDevice.prototype.detach = function (link) {
    this.links = this.links.filter(function (l) { return l !== link; });
    delete this.parsers[link.id];
    if (this.relayLink === link) this.relayLink = null;
  };

  SimDevice.prototype.changed = function () { if (this.onChange) this.onChange(this); };

  SimDevice.prototype.onBytes = function (bytes, link) {
    const parser = this.parsers[link.id];
    if (!parser) return;
    const frames = parser.push(bytes);
    for (const f of frames) this.handle(f, link);
  };

  SimDevice.prototype.reply = function (link, type, seq, payload) {
    link.send(DS.proto.encodeFrame(type, seq, payload));
  };
  SimDevice.prototype.ack = function (link, f, extra) {
    const p = new Uint8Array(1 + (extra ? extra.length : 0));
    p[0] = f.type;
    if (extra) p.set(extra, 1);
    this.reply(link, T.ACK, f.seq, p);
  };
  SimDevice.prototype.nak = function (link, f, code) {
    this.reply(link, T.NAK, f.seq, Uint8Array.of(f.type, code));
  };

  SimDevice.prototype.stateBytes = function () {
    const sel = this.kind === DS.pack.KIND_SELECTOR;
    return DS.proto.encodeState({
      packValid: !!this.pack,
      count: this.parsed ? this.parsed.header.count : 0,
      current: sel ? this.shown : this.current,
      lightOn: this.lightNow().on,
      configId: this.parsed ? this.parsed.header.configId : 0,
      battMv: this.battMv, battPct: this.battPct,
      link: sel ? (this.sign ? 1 : 0) : this.links.length,
      synced: sel ? this.synced : 0xFF,
      aux: sel ? this.footer : 0,
    });
  };

  SimDevice.prototype.broadcastState = function () {
    const bytes = this.stateBytes();
    for (const l of this.links) this.reply(l, T.EVT_STATE, 0, bytes);
    this.changed();
  };

  SimDevice.prototype.setBattery = function (pct) {
    this.battPct = Math.max(0, Math.min(100, Math.round(pct)));
    this.battMv = Math.round(3300 + 8.4 * this.battPct);
    this.broadcastState();
  };

  // Structure checks on a received pack, as the firmware does before commit.
  SimDevice.prototype.validate = function (bytes) {
    let p;
    try { p = DS.pack.parse(bytes); } catch (e) { return null; }
    const h = p.header;
    if (h.kind !== this.kind) return null;
    if (h.count < 1 || h.count > this.maxStatuses) return null;
    if (h.imgW !== this.imgW || h.imgH !== this.imgH) return null;
    if (h.defaultIndex >= h.count) return null;
    return p;
  };

  SimDevice.prototype.handle = function (f, link) {
    const self = this;
    const P = DS.proto;
    switch (f.type) {
      case T.HELLO:
        this.reply(link, T.INFO, f.seq, P.encodeInfo({
          kind: this.kind, fwMajor: 0, fwMinor: 1, maxPayload: link.maxPayload, linkMtu: link.mtu,
          imgW: this.imgW, imgH: this.imgH, maxStatuses: this.maxStatuses,
          packCapacity: this.capacity, name: this.name,
        }));
        return;
      case T.GET_STATE:
        this.reply(link, T.STATE, f.seq, this.stateBytes());
        return;
      case T.SET_STATUS: {
        if (!this.pack) return this.nak(link, f, NAK.NO_PACK);
        if (f.payload.length < 1 || f.payload[0] >= this.parsed.header.count) return this.nak(link, f, NAK.BAD_ARG);
        this.ack(link, f);
        if (this.kind === DS.pack.KIND_SIGN) this.apply(f.payload[0]);
        else { this.select(f.payload[0]); this.sendNow(); }
        return;
      }
      case T.PACK_BEGIN: {
        if (f.payload.length < 12) return this.nak(link, f, NAK.BAD_ARG);
        const size = P.u32(f.payload, 0);
        if (size > this.capacity) return this.nak(link, f, NAK.TOO_BIG);
        if (size < DS.pack.HEADER) return this.nak(link, f, NAK.BAD_ARG);
        this.rx = { size: size, crc: P.u32(f.payload, 4), buf: new Uint8Array(size), next: 0 };
        return this.ack(link, f);
      }
      case T.PACK_DATA: {
        if (!this.rx) return this.nak(link, f, NAK.BAD_OFFSET);
        if (f.payload.length < 5) return this.nak(link, f, NAK.BAD_ARG);
        const off = P.u32(f.payload, 0);
        const data = f.payload.subarray(4);
        if (off === this.rx.next) {
          if (off + data.length > this.rx.size) return this.nak(link, f, NAK.BAD_ARG);
          this.rx.buf.set(data, off);
          this.rx.next += data.length;
        }
        const next = new Uint8Array(4);
        P.putU32(next, 0, this.rx.next);
        return this.ack(link, f, next);
      }
      case T.PACK_END: {
        if (!this.rx || this.rx.next !== this.rx.size) return this.nak(link, f, NAK.BAD_OFFSET);
        const rx = this.rx;
        this.rx = null;
        if (DS.codec.crc32(rx.buf) !== rx.crc) return this.nak(link, f, NAK.CRC);
        const parsed = this.validate(rx.buf);
        if (!parsed) return this.nak(link, f, NAK.BAD_PACK);
        this.pack = rx.buf;
        this.parsed = parsed;
        this.sprites = {};
        this.ack(link, f);
        const keep = this.kind === DS.pack.KIND_SIGN ? this.current : this.shown;
        const idx = keep < parsed.header.count ? keep : parsed.header.defaultIndex;
        if (this.kind === DS.pack.KIND_SIGN) this.apply(idx);
        else { this.synced = 0xFF; this.select(idx); this.sendNow(); }
        return;
      }
      case T.PREVIEW_LIGHT: {
        if (f.payload.length < 6) return this.nak(link, f, NAK.BAD_ARG);
        const secs = P.u16(f.payload, 4);
        this.preview = secs ? {
          r: f.payload[0], g: f.payload[1], b: f.payload[2], level: f.payload[3],
          until: Date.now() + secs * 1000,
        } : null;
        if (secs) setTimeout(function () { self.changed(); }, secs * 1000 + 30);
        this.ack(link, f);
        this.changed();
        return;
      }
      case T.IDENTIFY:
        this.identifyUntil = Date.now() + 1500;
        setTimeout(function () { self.changed(); }, 1530);
        this.ack(link, f);
        this.changed();
        return;
      case T.PACK_READ: {
        if (!this.pack) return this.nak(link, f, NAK.NO_PACK);
        if (f.payload.length < 6) return this.nak(link, f, NAK.BAD_ARG);
        const off = P.u32(f.payload, 0);
        if (off >= this.pack.length) return this.nak(link, f, NAK.BAD_ARG);
        const len = Math.min(P.u16(f.payload, 4), link.maxPayload - 4, this.pack.length - off);
        const out = new Uint8Array(4 + len);
        P.putU32(out, 0, off);
        out.set(this.pack.subarray(off, off + len), 4);
        return this.reply(link, T.PACK_CHUNK, f.seq, out);
      }
      case T.RELAY_OPEN:
        if (this.kind !== DS.pack.KIND_SELECTOR) return this.nak(link, f, NAK.UNKNOWN);
        if (!this.sign || !this.ownsSign) return this.nak(link, f, NAK.NO_SIGN);
        if (this.sending || (this.relayLink && this.relayLink !== link)) return this.nak(link, f, NAK.BUSY);
        this.relayLink = link;
        return this.ack(link, f);
      case T.RELAY_DATA:
        if (this.relayLink !== link || !this.sign) return this.nak(link, f, NAK.BUSY);
        this.sign.transport.write(f.payload.slice()).catch(function () {});
        return this.ack(link, f);
      case T.RELAY_CLOSE:
        if (this.relayLink === link) this.relayLink = null;
        return this.ack(link, f);
      default:
        return this.nak(link, f, NAK.UNKNOWN);
    }
  };

  // The light the device is showing right now.
  SimDevice.prototype.lightNow = function () {
    const now = Date.now();
    if (this.identifyUntil > now) return { on: true, r: 255, g: 255, b: 255, level: 255, master: 255 };
    if (this.preview && this.preview.until > now) {
      return { on: true, r: this.preview.r, g: this.preview.g, b: this.preview.b, level: this.preview.level, master: this.parsed ? this.parsed.header.master : 255 };
    }
    if (!this.parsed) return { on: false, r: 0, g: 0, b: 0, level: 0, master: 0 };
    const idx = this.kind === DS.pack.KIND_SELECTOR ? this.shown : this.current;
    const e = this.parsed.entries[idx];
    if (!e) return { on: false, r: 0, g: 0, b: 0, level: 0, master: 0 };
    let on = e.lightOn;
    if (this.kind === DS.pack.KIND_SELECTOR && now > this.lightUntil) on = false;
    return { on: on, r: e.r, g: e.g, b: e.b, level: e.level, master: this.parsed.header.master };
  };

  SimDevice.prototype.sprite = function (id) {
    if (!this.parsed) return null;
    if (this.sprites[id] === undefined) {
      const s = this.parsed.sprites.filter(function (x) { return x.id === id; })[0];
      this.sprites[id] = s ? { w: s.w, h: s.h, y: s.y, data: DS.codec.decodeImage(s.data, s.w, s.h).data } : null;
    }
    return this.sprites[id];
  };

  /* What is on the screen: the status image with any footer or badge drawn
   * over it, centred left to right at the sprite's stored y. */
  SimDevice.prototype.screen = function () {
    if (!this.display) return null;
    let id = 0;
    if (this.kind === DS.pack.KIND_SELECTOR) id = this.footer;
    else if (this.battPct <= LOW_BATT_PCT) id = DS.pack.SPRITE_LOW_BATT;
    const sp = id ? this.sprite(id) : null;
    if (!sp) return this.display;
    const out = { w: this.display.w, h: this.display.h, data: this.display.data.slice() };
    const x0 = (out.w - sp.w) >> 1;
    for (let y = 0; y < sp.h; y++) {
      const Y = sp.y + y;
      if (Y < 0 || Y >= out.h) continue;
      for (let x = 0; x < sp.w; x++) {
        const X = x0 + x;
        if (X >= 0 && X < out.w) DS.codec.setPixel(out, X, Y, DS.codec.getPixel(sp, x, y));
      }
    }
    return out;
  };

  // ---- sign ----
  SimDevice.prototype.apply = function (index) {
    const self = this;
    this.current = index;
    const e = this.parsed.entries[index];
    const img = DS.codec.decodeImage(e.image, this.imgW, this.imgH);
    this.refreshUntil = Date.now() + this.refreshMs;
    setTimeout(function () {
      if (self.current !== index) return;
      self.display = img;
      self.refreshUntil = 0;
      self.changed();
    }, this.refreshMs);
    this.broadcastState();
  };

  // ---- selector ----
  SimDevice.prototype.wake = function () {
    const self = this;
    const h = this.parsed.header;
    const now = Date.now();
    this.awakeUntil = now + h.screenSecs * 1000;
    this.lightUntil = now + h.lightSecs * 1000;
    clearTimeout(this.sleepTimer);
    this.sleepTimer = setTimeout(function () { self.changed(); }, Math.max(h.screenSecs, h.lightSecs) * 1000 + 50);
    if (h.lightSecs < h.screenSecs) setTimeout(function () { self.changed(); }, h.lightSecs * 1000 + 50);
  };

  SimDevice.prototype.select = function (index) {
    this.shown = index;
    const e = this.parsed.entries[index];
    this.display = DS.codec.decodeImage(e.image, this.imgW, this.imgH);
    this.footer = FOOTER.SENDING;
    this.wake();
    this.changed();
  };

  // The knob: n detents, positive is clockwise. Wraps round the list.
  SimDevice.prototype.turn = function (n) {
    const self = this;
    if (this.kind !== DS.pack.KIND_SELECTOR || !this.parsed) return;
    const count = this.parsed.header.count;
    const from = this.shown < count ? this.shown : 0;
    this.select(((from + n) % count + count) % count);
    clearTimeout(this.sendTimer);
    this.sendTimer = setTimeout(function () { self.sendNow(); }, this.parsed.header.sendDelayMs);
  };

  SimDevice.prototype.press = function () {
    if (this.kind !== DS.pack.KIND_SELECTOR || !this.parsed) return;
    if (this.shown >= this.parsed.header.count) this.select(this.parsed.header.defaultIndex);
    else { this.wake(); this.changed(); }
    this.sendNow();
  };

  // The sign reports changes made elsewhere (the app, say); follow them.
  SimDevice.prototype.signState = function (st) {
    if (!this.parsed || !st.packValid) return;
    if (st.configId !== this.parsed.header.configId) {
      if (this.synced !== 0) { this.synced = 0; this.changed(); }
      return;
    }
    this.synced = 1;
    if (this.sending || this.sendTimer) return;
    if (st.current < this.parsed.header.count && st.current !== this.shown) {
      this.shown = st.current;
      this.display = DS.codec.decodeImage(this.parsed.entries[st.current].image, this.imgW, this.imgH);
      this.footer = FOOTER.ON_DOOR;
      this.broadcastState();
    } else if (st.current === this.shown && this.footer === FOOTER.OUT_OF_SYNC) {
      this.footer = FOOTER.ON_DOOR;       // the sign has been given the same list again
      this.broadcastState();
    }
  };

  SimDevice.prototype.dropSign = function () {
    if (this.sign && this.ownsSign) this.sign.close();
    this.sign = null;
    this.ownsSign = false;
    if (this.relayLink) { this.reply(this.relayLink, T.EVT_RELAY_CLOSED, 0, new Uint8Array(0)); this.relayLink = null; }
  };

  // Connect this selector to a simulated sign over its own link.
  SimDevice.prototype.linkTo = function (signSim) {
    const self = this;
    this.dropSign();
    if (!signSim) { this.broadcastState(); return; }
    const transport = simLink(signSim, { mtu: 240, latency: 6 });
    this.sign = new DS.proto.Device(transport, { seqMax: 127 });
    this.ownsSign = true;
    this.sign.onState = function (st) { self.signState(st); };
    // Everything the sign sends is also passed up an open tunnel.
    const inner = transport.onData;
    transport.onData = function (bytes) {
      inner(bytes);
      const l = self.relayLink;
      if (!l) return;
      for (let o = 0; o < bytes.length; o += l.maxPayload) self.reply(l, T.EVT_RELAY, 0, bytes.subarray(o, o + l.maxPayload));
    };
    this.signReady();
  };

  /* Drive a sign the app is already connected to (real hardware, say). The
   * app must pass that sign's state changes to signState(). */
  SimDevice.prototype.useSign = function (device) {
    this.dropSign();
    this.sign = device || null;
    this.ownsSign = false;
    if (this.sign) this.signReady(); else this.broadcastState();
  };

  /* The link to the sign has just come up. Send a choice that was made while
   * the sign was out of reach; otherwise ask the sign what it is showing and
   * follow it. Same as SelectorDevice::signUp() in the firmware. */
  SimDevice.prototype.signReady = async function () {
    this.broadcastState();
    if (!this.parsed) return;
    if (this.footer === FOOTER.NO_LINK && this.shown < this.parsed.header.count) { this.sendNow(); return; }
    if (this.sending) return;
    const sign = this.sign;
    let st;
    try { st = await sign.getState(); } catch (e) { return; }
    if (this.sign !== sign || !this.parsed) return;
    if (!st.packValid || st.configId !== this.parsed.header.configId) {
      this.synced = 0;
      if (!this.sending && !this.sendTimer) this.footer = FOOTER.OUT_OF_SYNC;
      this.broadcastState();
      return;
    }
    this.signState(st);
    if (st.current === this.shown && !this.sending && !this.sendTimer && this.footer !== FOOTER.ON_DOOR) {
      this.footer = FOOTER.ON_DOOR;
      this.broadcastState();
    }
  };

  // Send the shown status to the sign, as the firmware does after the pause.
  SimDevice.prototype.sendNow = async function () {
    clearTimeout(this.sendTimer);
    this.sendTimer = null;
    if (!this.parsed) return;
    const index = this.shown;
    this.footer = FOOTER.SENDING;
    this.sending = true;
    if (this.relayLink) {                 // the knob takes priority over a tunnel
      this.reply(this.relayLink, T.EVT_RELAY_CLOSED, 0, new Uint8Array(0));
      this.relayLink = null;
    }
    this.changed();
    try {
      if (!this.sign) throw new Error('no link');
      const st = await this.sign.getState();
      if (!st.packValid || st.configId !== this.parsed.header.configId) {
        this.synced = 0;
        this.footer = FOOTER.OUT_OF_SYNC;
      } else {
        this.synced = 1;
        await this.sign.client.request(T.SET_STATUS, Uint8Array.of(index), { timeout: 3000 });
        if (this.shown === index) this.footer = FOOTER.ON_DOOR;
      }
    } catch (e) {
      this.footer = FOOTER.NO_LINK;
    }
    this.sending = false;
    this.broadcastState();
  };

  DS.sim = { SimDevice: SimDevice, simLink: simLink, FOOTER: FOOTER, NAK: NAK, LOW_BATT_PCT: LOW_BATT_PCT };
})(globalThis.DS = globalThis.DS || {});
