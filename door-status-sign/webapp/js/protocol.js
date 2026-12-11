/* The link protocol spoken over Bluetooth LE (a UART-style service), USB
 * serial and the built-in simulator. The same frames go from the app to a
 * device and from the selector to the sign.
 *
 * Frame:  D5 5A | LEN u16 | TYPE u8 | SEQ u8 | PAYLOAD | CRC16 u16
 *   LEN counts TYPE, SEQ and PAYLOAD. CRC16 (CCITT-FALSE) covers LEN..PAYLOAD.
 *   Integers are little-endian. A reply carries the SEQ of its request.
 *   SEQ 0 is used for unsolicited events.
 */
(function (DS) {
  'use strict';

  const T = {
    HELLO: 0x01, GET_STATE: 0x02, SET_STATUS: 0x03, PACK_BEGIN: 0x04, PACK_DATA: 0x05,
    PACK_END: 0x06, PREVIEW_LIGHT: 0x07, IDENTIFY: 0x08, PACK_READ: 0x09,
    RELAY_OPEN: 0x0A, RELAY_DATA: 0x0B, RELAY_CLOSE: 0x0C,
    ACK: 0x80, INFO: 0x81, STATE: 0x82, PACK_CHUNK: 0x89, NAK: 0x8F,
    EVT_STATE: 0xC2, EVT_RELAY: 0xCB, EVT_RELAY_CLOSED: 0xCC,
  };

  const NAK_TEXT = {
    1: 'unknown request', 2: 'bad argument', 3: 'no configuration on the device',
    4: 'configuration too large for the device', 5: 'data arrived out of order',
    6: 'checksum mismatch', 7: 'storage error', 8: 'device busy',
    9: 'configuration not valid for this device',
    10: 'the selector is not connected to the sign',
  };

  const SOF0 = 0xD5, SOF1 = 0x5A;
  const MAX_PAYLOAD = 1024;
  const PROTO_VERSION = 1;

  function encodeFrame(type, seq, payload) {
    payload = payload || new Uint8Array(0);
    const len = payload.length + 2;
    const out = new Uint8Array(len + 6);
    out[0] = SOF0; out[1] = SOF1;
    out[2] = len & 0xFF; out[3] = len >> 8;
    out[4] = type; out[5] = seq;
    out.set(payload, 6);
    const crc = DS.codec.crc16(out, 2, 6 + payload.length);
    out[6 + payload.length] = crc & 0xFF;
    out[7 + payload.length] = crc >> 8;
    return out;
  }

  // Byte-stream parser. Feed it whatever arrives; it returns whole frames and
  // resynchronises on the start bytes after any corruption.
  function FrameParser() {
    this.buf = new Uint8Array(0);
    this.errors = 0;
  }
  FrameParser.prototype.push = function (bytes) {
    const joined = new Uint8Array(this.buf.length + bytes.length);
    joined.set(this.buf, 0);
    joined.set(bytes, this.buf.length);
    let b = joined;
    const frames = [];
    let i = 0;
    for (;;) {
      while (i < b.length && b[i] !== SOF0) i++;
      if (b.length - i < 2) break;
      if (b[i + 1] !== SOF1) { i++; continue; }
      if (b.length - i < 4) break;
      const len = b[i + 2] | (b[i + 3] << 8);
      if (len < 2 || len > MAX_PAYLOAD + 2) { i++; this.errors++; continue; }
      if (b.length - i < len + 6) break;
      const crc = b[i + 4 + len] | (b[i + 5 + len] << 8);
      if (crc !== DS.codec.crc16(b, i + 2, i + 4 + len)) { i++; this.errors++; continue; }
      frames.push({ type: b[i + 4], seq: b[i + 5], payload: b.slice(i + 6, i + 4 + len) });
      i += len + 6;
    }
    this.buf = b.slice(i);
    return frames;
  };

  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function putU32(b, o, v) { b[o] = v & 0xFF; b[o + 1] = (v >>> 8) & 0xFF; b[o + 2] = (v >>> 16) & 0xFF; b[o + 3] = (v >>> 24) & 0xFF; }
  function putU16(b, o, v) { b[o] = v & 0xFF; b[o + 1] = (v >>> 8) & 0xFF; }

  // INFO, 36 bytes
  function encodeInfo(i) {
    const b = new Uint8Array(36);
    b[0] = PROTO_VERSION; b[1] = i.kind; b[2] = i.fwMajor; b[3] = i.fwMinor;
    putU16(b, 4, i.maxPayload); putU16(b, 6, i.linkMtu);
    putU16(b, 8, i.imgW); putU16(b, 10, i.imgH);
    b[12] = i.maxStatuses; b[13] = 0;
    putU32(b, 16, i.packCapacity);
    b.set(new TextEncoder().encode(i.name).subarray(0, 15), 20);
    return b;
  }
  function parseInfo(b) {
    if (b.length < 36) throw new Error('Device sent a short INFO reply');
    let end = 20;
    while (end < 36 && b[end] !== 0) end++;
    return {
      proto: b[0], kind: b[1], fwMajor: b[2], fwMinor: b[3],
      maxPayload: u16(b, 4), linkMtu: u16(b, 6), imgW: u16(b, 8), imgH: u16(b, 10),
      maxStatuses: b[12], packCapacity: u32(b, 16),
      name: new TextDecoder().decode(b.subarray(20, end)),
    };
  }

  /* STATE, 16 bytes
   *   0 pack valid, 1 status count, 2 current status (0xFF none), 3 light on,
   *   4 u32 config id, 8 u16 battery mV, 10 battery %, 
   *   11 link:   sign = number of connections; selector = 1 when connected to the sign
   *   12 synced: selector only, 1 same status list as the sign, 0 different, 0xFF unknown
   *   13 aux:    selector = footer shown (0 none, 1 on the door, 2 sending, 3 no link,
   *              4 out of sync); sign = bit 0 external power, bit 1 charging */
  function encodeState(s) {
    const b = new Uint8Array(16);
    b[0] = s.packValid ? 1 : 0; b[1] = s.count; b[2] = s.current; b[3] = s.lightOn ? 1 : 0;
    putU32(b, 4, s.configId >>> 0);
    putU16(b, 8, s.battMv); b[10] = s.battPct; b[11] = s.link; b[12] = s.synced;
    b[13] = s.aux || 0;
    return b;
  }
  function parseState(b) {
    if (b.length < 16) throw new Error('Device sent a short STATE reply');
    return {
      packValid: b[0] === 1, count: b[1], current: b[2], lightOn: b[3] === 1,
      configId: u32(b, 4), battMv: u16(b, 8), battPct: b[10], link: b[11], synced: b[12],
      aux: b[13],
    };
  }

  /* Request/response client over a transport.
   * A transport provides: write(bytes) -> Promise, close() -> Promise, and
   * calls its onData(bytes) and onClose() properties. */
  function Client(transport, opts) {
    const self = this;
    opts = opts || {};
    this.transport = transport;
    this.parser = new FrameParser();
    this.seqMin = opts.seqMin || 1;        // a relayed client uses its own range
    this.seqMax = opts.seqMax || 255;
    this.seq = this.seqMin - 1;
    this.pending = null;
    this.queue = Promise.resolve();
    this.onEvent = null;
    this.onLog = null;
    this.closed = false;
    transport.onData = function (bytes) { self._rx(bytes); };
    const prevClose = transport.onClose;
    transport.onClose = function () {
      self.closed = true;
      if (self.pending) { self.pending.fail(new Error('Connection closed')); }
      if (prevClose) prevClose();
      if (self.onClose) self.onClose();
    };
  }

  Client.prototype._rx = function (bytes) {
    const frames = this.parser.push(bytes);
    for (const f of frames) {
      if (this.onLog) this.onLog('rx', f);
      if (f.seq === 0 || f.type >= 0xC0) {
        if (this.onEvent) this.onEvent(f);
      } else if (this.pending && f.seq === this.pending.seq) {
        this.pending.done(f);
      }
    }
  };

  Client.prototype._once = function (type, payload, timeout, seq) {
    const self = this;
    return new Promise(function (resolve, reject) {
      const timer = setTimeout(function () {
        self.pending = null;
        const e = new Error('No reply from the device');
        e.timeout = true;
        reject(e);
      }, timeout);
      self.pending = {
        seq: seq,
        done: function (f) { clearTimeout(timer); self.pending = null; resolve(f); },
        fail: function (e) { clearTimeout(timer); self.pending = null; reject(e); },
      };
      const frame = encodeFrame(type, seq, payload);
      if (self.onLog) self.onLog('tx', { type: type, seq: seq, payload: payload || new Uint8Array(0) });
      Promise.resolve(self.transport.write(frame)).catch(function (e) {
        if (self.pending && self.pending.seq === seq) self.pending.fail(e);
      });
    });
  };

  // Sends a request and resolves with the reply frame. A NAK rejects with an
  // Error carrying .nak (the code). Timeouts are retried with the same SEQ.
  Client.prototype.request = function (type, payload, opts) {
    const self = this;
    opts = opts || {};
    const timeout = opts.timeout || 3000;
    const retries = opts.retries === undefined ? 2 : opts.retries;
    const run = function () {
      if (self.closed) return Promise.reject(new Error('Not connected'));
      self.seq = self.seq >= self.seqMax ? self.seqMin : self.seq + 1;
      const seq = self.seq;
      let attempt = 0;
      const tryOnce = function () {
        return self._once(type, payload, timeout, seq).catch(function (e) {
          if (e.timeout && attempt < retries && !self.closed) { attempt++; return tryOnce(); }
          throw e;
        });
      };
      return tryOnce().then(function (f) {
        if (f.type === T.NAK) {
          const code = f.payload[1];
          const e = new Error('Device refused: ' + (NAK_TEXT[code] || 'error ' + code));
          e.nak = code;
          throw e;
        }
        return f;
      });
    };
    const p = this.queue.then(run, run);
    this.queue = p.catch(function () {});
    return p;
  };

  /* A connected sign or selector. */
  function Device(transport, opts) {
    const self = this;
    this.transport = transport;
    this.client = new Client(transport, opts);
    this.info = null;
    this.state = null;
    this.relay = null;         // RelayTransport riding on this device, if any
    this.onState = null;
    this.onClose = null;
    this.client.onEvent = function (f) {
      if (f.type === T.EVT_STATE) {
        try { self.state = parseState(f.payload); } catch (e) { return; }
        if (self.onState) self.onState(self.state);
      } else if (f.type === T.EVT_RELAY || f.type === T.EVT_RELAY_CLOSED) {
        if (self.relay) self.relay.feed(f);
      }
    };
    this.client.onClose = function () {
      if (self.relay) self.relay.dropped();
      if (self.onClose) self.onClose();
    };
  }

  Device.prototype.hello = async function () {
    const f = await this.client.request(T.HELLO, null, { timeout: 2500, retries: 3 });
    this.info = parseInfo(f.payload);
    if (this.info.proto !== PROTO_VERSION) throw new Error('Device speaks protocol ' + this.info.proto + ', this app speaks ' + PROTO_VERSION);
    if (this.transport.setChunk) this.transport.setChunk(this.info.linkMtu);
    return this.info;
  };

  Device.prototype.getState = async function () {
    const f = await this.client.request(T.GET_STATE);
    this.state = parseState(f.payload);
    if (this.onState) this.onState(this.state);
    return this.state;
  };

  Device.prototype.setStatus = async function (index) {
    await this.client.request(T.SET_STATUS, Uint8Array.of(index), { timeout: 8000 });
    return this.getState();
  };

  // Shows a colour on the light for a few seconds without changing the
  // stored configuration. seconds = 0 cancels.
  Device.prototype.previewLight = function (rgb, level, seconds) {
    const p = new Uint8Array(6);
    p[0] = rgb[0]; p[1] = rgb[1]; p[2] = rgb[2]; p[3] = level;
    putU16(p, 4, seconds);
    return this.client.request(T.PREVIEW_LIGHT, p);
  };

  Device.prototype.identify = function () { return this.client.request(T.IDENTIFY); };

  Device.prototype.upload = async function (pack, configId, onProgress) {
    const begin = new Uint8Array(12);
    putU32(begin, 0, pack.length);
    putU32(begin, 4, DS.codec.crc32(pack));
    putU32(begin, 8, configId >>> 0);
    await this.client.request(T.PACK_BEGIN, begin, { timeout: 30000, retries: 0 });
    const step = Math.max(16, Math.min(this.info.maxPayload, MAX_PAYLOAD) - 4);
    let off = 0;
    while (off < pack.length) {
      const n = Math.min(step, pack.length - off);
      const p = new Uint8Array(4 + n);
      putU32(p, 0, off);
      p.set(pack.subarray(off, off + n), 4);
      const f = await this.client.request(T.PACK_DATA, p, { timeout: 4000, retries: 3 });
      const next = u32(f.payload, 1);
      if (next <= off && next !== pack.length) throw new Error('Upload stalled at byte ' + off);
      off = next;
      if (onProgress) onProgress(off, pack.length);
    }
    await this.client.request(T.PACK_END, null, { timeout: 30000, retries: 0 });
    return this.getState();
  };

  // Reads the stored pack back from the device.
  Device.prototype.readPack = async function (onProgress) {
    const want = Math.max(1, Math.min(this.info.maxPayload, MAX_PAYLOAD) - 4);
    const req = new Uint8Array(6);
    let out = new Uint8Array(DS.pack.HEADER);
    let total = DS.pack.HEADER;
    let sized = false;
    let off = 0;
    while (off < total) {
      putU32(req, 0, off); putU16(req, 4, Math.min(want, total - off));
      const f = await this.client.request(T.PACK_READ, req);
      const got = f.payload.subarray(4, 4 + (total - off));
      if (f.type !== T.PACK_CHUNK || u32(f.payload, 0) !== off || got.length === 0) {
        throw new Error('Read-back failed at byte ' + off);
      }
      out.set(got, off);
      off += got.length;
      if (!sized && off >= DS.pack.HEADER) {
        const h = DS.pack.parseHeader(out);
        total = h.srcOff + h.srcLen;
        if (total < DS.pack.HEADER || total > 8 * 1024 * 1024) throw new Error('Device holds a damaged configuration');
        const grown = new Uint8Array(total);
        grown.set(out.subarray(0, Math.min(off, total)), 0);
        out = grown;
        sized = true;
      }
      if (onProgress && sized) onProgress(Math.min(off, total), total);
    }
    return out;
  };

  // Reads only the editable configuration stored at the end of the pack.
  Device.prototype.readSource = async function () {
    const self = this;
    const want = Math.max(1, Math.min(this.info.maxPayload, MAX_PAYLOAD) - 4);
    async function span(from, len) {
      const out = new Uint8Array(len);
      const req = new Uint8Array(6);
      let got = 0;
      while (got < len) {
        putU32(req, 0, from + got); putU16(req, 4, Math.min(want, len - got));
        const f = await self.client.request(T.PACK_READ, req);
        const part = f.payload.subarray(4, 4 + (len - got));
        if (f.type !== T.PACK_CHUNK || u32(f.payload, 0) !== from + got || part.length === 0) {
          throw new Error('Read-back failed at byte ' + (from + got));
        }
        out.set(part, got);
        got += part.length;
      }
      return out;
    }
    const h = DS.pack.parseHeader(await span(0, DS.pack.HEADER));
    if (!h.srcLen || h.srcLen > 256 * 1024) return { header: h, source: null };
    let source = null;
    try { source = JSON.parse(new TextDecoder().decode(await span(h.srcOff, h.srcLen))); } catch (e) { source = null; }
    return { header: h, source: source };
  };

  Device.prototype.close = function () { return this.transport.close(); };

  /* A byte tunnel to the sign through a connected selector. The selector
   * forwards RELAY_DATA payloads to the sign over its own radio link and
   * returns whatever the sign sends as EVT_RELAY. It closes the tunnel by
   * itself when the knob is used; the next write reopens it. */
  function RelayTransport(via) {
    this.via = via;
    this.label = 'through the selector';
    this.isOpen = false;
    this.closed = false;
    this.onData = null;
    this.onClose = null;
    this.idle = null;
    this.chain = Promise.resolve();
  }
  RelayTransport.prototype.feed = function (f) {
    if (this.closed) return;
    if (f.type === T.EVT_RELAY_CLOSED) { this.isOpen = false; return; }
    if (this.onData) this.onData(f.payload);
  };
  RelayTransport.prototype.dropped = function () {
    if (this.closed) return;
    this.closed = true;
    this.isOpen = false;
    clearTimeout(this.idle);
    if (this.via.relay === this) this.via.relay = null;
    if (this.onClose) this.onClose();
  };
  RelayTransport.prototype._send = async function (bytes) {
    if (this.closed) throw new Error('Not connected');
    const c = this.via.client;
    const max = Math.max(16, Math.min(this.via.info.maxPayload, MAX_PAYLOAD));
    for (let o = 0; o < bytes.length; o += max) {
      const piece = bytes.subarray(o, o + max);
      for (let attempt = 0; ; attempt++) {
        try {
          if (!this.isOpen) { await c.request(T.RELAY_OPEN, null, { timeout: 3000, retries: 1 }); this.isOpen = true; }
          await c.request(T.RELAY_DATA, piece, { timeout: 3000, retries: 1 });
          break;
        } catch (e) {
          if (e.nak === 8 && attempt < 2) { this.isOpen = false; continue; }   // tunnel was closed under us
          throw e;
        }
      }
    }
    const self = this;
    clearTimeout(this.idle);
    this.idle = setTimeout(function () {
      if (self.closed || !self.isOpen) return;
      self.isOpen = false;
      c.request(T.RELAY_CLOSE, null, { timeout: 2000, retries: 0 }).catch(function () {});
    }, 2500);
  };
  RelayTransport.prototype.write = function (bytes) {
    const self = this;
    const p = this.chain.then(function () { return self._send(bytes); });
    this.chain = p.catch(function () {});
    return p;
  };
  RelayTransport.prototype.close = function () {
    if (this.closed) return Promise.resolve();
    const open = this.isOpen;
    this.dropped();
    if (open && !this.via.client.closed) {
      return this.via.client.request(T.RELAY_CLOSE, null, { timeout: 2000, retries: 0 }).catch(function () {});
    }
    return Promise.resolve();
  };

  Device.prototype.openRelay = function () {
    if (this.relay) this.relay.dropped();
    this.relay = new RelayTransport(this);
    return this.relay;
  };

  DS.proto = {
    T: T, NAK_TEXT: NAK_TEXT, PROTO_VERSION: PROTO_VERSION, MAX_PAYLOAD: MAX_PAYLOAD,
    encodeFrame: encodeFrame, FrameParser: FrameParser, Client: Client, Device: Device,
    RelayTransport: RelayTransport,
    encodeInfo: encodeInfo, parseInfo: parseInfo, encodeState: encodeState, parseState: parseState,
    u16: u16, u32: u32, putU16: putU16, putU32: putU32,
  };
})(globalThis.DS = globalThis.DS || {});
