/* Checksums and 1-bit image coding shared by the web app, the simulator and
 * (as a C++ port in firmware/libraries/DoorSignCore) the devices.
 *
 * A 1-bit image is {w, h, data}: data is a Uint8Array of h rows, each
 * stride = ceil(w / 8) bytes, most significant bit leftmost, 1 = ink.
 */
(function (DS) {
  'use strict';

  // CRC-16/CCITT-FALSE: polynomial 0x1021, initial value 0xFFFF, no reflection.
  function crc16(bytes, start, end) {
    let crc = 0xFFFF;
    const a = start || 0;
    const b = end === undefined ? bytes.length : end;
    for (let i = a; i < b; i++) {
      crc ^= bytes[i] << 8;
      for (let k = 0; k < 8; k++) {
        crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
      }
    }
    return crc;
  }

  // CRC-32 (IEEE 802.3): reflected, initial value and final XOR 0xFFFFFFFF.
  let crcTable = null;
  function crc32(bytes, seed) {
    if (!crcTable) {
      crcTable = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        crcTable[n] = c >>> 0;
      }
    }
    let crc = ((seed === undefined ? 0 : seed) ^ 0xFFFFFFFF) >>> 0;
    for (let i = 0; i < bytes.length; i++) {
      crc = (crcTable[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8)) >>> 0;
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function stride(w) { return (w + 7) >> 3; }

  function newImage(w, h) {
    return { w: w, h: h, data: new Uint8Array(stride(w) * h) };
  }

  function getPixel(img, x, y) {
    return (img.data[y * stride(img.w) + (x >> 3)] >> (7 - (x & 7))) & 1;
  }

  function setPixel(img, x, y, v) {
    const i = y * stride(img.w) + (x >> 3);
    const m = 0x80 >> (x & 7);
    if (v) img.data[i] |= m; else img.data[i] &= ~m;
  }

  // PackBits. Control byte n: 0..127 copy the next n + 1 bytes;
  // 129..255 repeat the next byte 257 - n times; 128 is never written.
  function packBitsEncode(src) {
    const out = [];
    const n = src.length;
    let i = 0;
    while (i < n) {
      let run = 1;
      while (i + run < n && run < 128 && src[i + run] === src[i]) run++;
      if (run >= 3) {
        out.push(257 - run, src[i]);
        i += run;
        continue;
      }
      const start = i;
      let len = 0;
      while (i < n && len < 128) {
        let r = 1;
        while (i + r < n && r < 3 && src[i + r] === src[i]) r++;
        if (r >= 3) break;
        i++; len++;
      }
      out.push(len - 1);
      for (let k = 0; k < len; k++) out.push(src[start + k]);
    }
    return Uint8Array.from(out);
  }

  function packBitsDecode(src, outLen) {
    const out = new Uint8Array(outLen);
    let i = 0, o = 0;
    while (i < src.length && o < outLen) {
      const c = src[i++];
      if (c < 128) {
        const len = c + 1;
        if (i + len > src.length || o + len > outLen) throw new Error('PackBits: literal overruns');
        out.set(src.subarray(i, i + len), o);
        i += len; o += len;
      } else if (c > 128) {
        const len = 257 - c;
        if (i >= src.length || o + len > outLen) throw new Error('PackBits: run overruns');
        out.fill(src[i++], o, o + len);
        o += len;
      }
    }
    if (o !== outLen) throw new Error('PackBits: short data');
    return out;
  }

  const METHOD_RAW = 0;
  const METHOD_XOR_PACKBITS = 1;

  // Encoded image: one method byte, then the payload.
  // Method 1 XORs every row with the row above it (the first row is stored as
  // is) and PackBits-compresses the result. Text has long vertical strokes,
  // so most delta bytes are zero.
  function encodeImage(img) {
    const st = stride(img.w);
    const delta = new Uint8Array(img.data.length);
    for (let y = 0; y < img.h; y++) {
      for (let x = 0; x < st; x++) {
        const i = y * st + x;
        delta[i] = y === 0 ? img.data[i] : img.data[i] ^ img.data[i - st];
      }
    }
    const packed = packBitsEncode(delta);
    if (packed.length < img.data.length) {
      const out = new Uint8Array(packed.length + 1);
      out[0] = METHOD_XOR_PACKBITS;
      out.set(packed, 1);
      return out;
    }
    const out = new Uint8Array(img.data.length + 1);
    out[0] = METHOD_RAW;
    out.set(img.data, 1);
    return out;
  }

  function decodeImage(bytes, w, h) {
    const st = stride(w);
    const img = newImage(w, h);
    const method = bytes[0];
    const body = bytes.subarray(1);
    if (method === METHOD_RAW) {
      if (body.length !== st * h) throw new Error('Image: wrong raw length');
      img.data.set(body);
    } else if (method === METHOD_XOR_PACKBITS) {
      const delta = packBitsDecode(body, st * h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < st; x++) {
          const i = y * st + x;
          img.data[i] = y === 0 ? delta[i] : delta[i] ^ img.data[i - st];
        }
      }
    } else {
      throw new Error('Image: unknown method ' + method);
    }
    return img;
  }

  function hex(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
    return s;
  }

  DS.codec = {
    crc16: crc16, crc32: crc32, stride: stride, newImage: newImage,
    getPixel: getPixel, setPixel: setPixel,
    packBitsEncode: packBitsEncode, packBitsDecode: packBitsDecode,
    encodeImage: encodeImage, decodeImage: decodeImage, hex: hex,
    METHOD_RAW: METHOD_RAW, METHOD_XOR_PACKBITS: METHOD_XOR_PACKBITS,
  };
})(globalThis.DS = globalThis.DS || {});
