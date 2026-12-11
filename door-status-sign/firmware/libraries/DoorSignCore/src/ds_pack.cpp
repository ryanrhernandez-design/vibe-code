#include "ds_pack.h"
#include "ds_codec.h"
#include <string.h>

namespace ds {

bool packParseHeader(const uint8_t* b, PackHeader& h) {
  if (b[0] != 'D' || b[1] != 'S' || b[2] != 'P' || b[3] != 'K') return false;
  h.version = b[4]; h.kind = b[5]; h.count = b[6]; h.defaultIndex = b[7];
  h.configId = rd32(b + 8);
  h.imgW = rd16(b + 12); h.imgH = rd16(b + 14);
  h.master = b[16]; h.flags = b[17];
  h.sendDelayMs = rd16(b + 18); h.lightSecs = rd16(b + 20); h.screenSecs = rd16(b + 22);
  h.spriteCount = b[24]; h.entrySize = b[25];
  h.headerSize = rd16(b + 26);
  h.spriteTableOff = rd32(b + 28); h.srcOff = rd32(b + 32); h.srcLen = rd32(b + 36);
  if (h.version != 1) return false;
  if (h.entrySize < PACK_ENTRY || h.headerSize < PACK_HEADER) return false;
  return true;
}

// [off, off + len) lies inside the blob and after the header.
static bool spanOk(uint32_t size, const PackHeader& h, uint32_t off, uint32_t len) {
  return off >= h.headerSize && len <= size && off <= size - len;
}

bool packEntry(BlobReader& blob, const PackHeader& h, uint8_t index, PackEntry& e) {
  if (index >= h.count) return false;
  uint8_t b[PACK_ENTRY];
  const uint32_t at = (uint32_t)h.headerSize + (uint32_t)index * h.entrySize;
  const uint32_t size = blob.size();
  if (h.entrySize > size || at > size - h.entrySize) return false;
  if (!blob.read(at, b, PACK_ENTRY)) return false;
  e.r = b[0]; e.g = b[1]; e.b = b[2]; e.level = b[3];
  e.lightOn = (b[4] & 1) != 0;
  e.imgOff = rd32(b + 8); e.imgLen = rd32(b + 12);
  return spanOk(size, h, e.imgOff, e.imgLen);
}

static bool spriteAt(BlobReader& blob, const PackHeader& h, uint8_t i, PackSprite& s) {
  uint8_t b[PACK_SPRITE];
  const uint32_t size = blob.size();
  if (h.spriteTableOff > size || (uint32_t)i * PACK_SPRITE > size - h.spriteTableOff) return false;
  const uint32_t at = h.spriteTableOff + (uint32_t)i * PACK_SPRITE;
  if (PACK_SPRITE > size - at) return false;
  if (!blob.read(at, b, PACK_SPRITE)) return false;
  s.id = b[0];
  s.w = rd16(b + 2); s.h = rd16(b + 4); s.y = rd16(b + 6);
  s.off = rd32(b + 8); s.len = rd32(b + 12);
  return spanOk(size, h, s.off, s.len);
}

bool packSprite(BlobReader& blob, const PackHeader& h, uint8_t id, PackSprite& s) {
  for (uint8_t i = 0; i < h.spriteCount; i++) {
    if (!spriteAt(blob, h, i, s)) return false;
    if (s.id == id) return true;
  }
  return false;
}

bool packValidate(BlobReader& blob, uint8_t kind, uint16_t imgW, uint16_t imgH, PackHeader& out) {
  uint8_t b[PACK_HEADER];
  PackHeader h;
  if (blob.size() < PACK_HEADER || !blob.read(0, b, PACK_HEADER)) return false;
  if (!packParseHeader(b, h)) return false;
  PackEntry e;
  for (uint16_t i = 0; i < h.count; i++) if (!packEntry(blob, h, (uint8_t)i, e)) return false;
  PackSprite s;
  for (uint16_t i = 0; i < h.spriteCount; i++) if (!spriteAt(blob, h, (uint8_t)i, s)) return false;
  if (h.kind != kind) return false;
  if (h.count < 1 || h.count > DS_MAX_STATUSES) return false;
  if (h.imgW != imgW || h.imgH != imgH) return false;
  if (h.defaultIndex >= h.count) return false;
  out = h;
  return true;
}

bool packDecodeImage(BlobReader& blob, uint32_t off, uint32_t len, uint8_t* out, uint16_t w, uint16_t h) {
  ImageDecoder dec;
  dec.begin(out, w, h);
  uint8_t chunk[128];
  while (len) {
    const uint32_t n = len < sizeof(chunk) ? len : (uint32_t)sizeof(chunk);
    if (!blob.read(off, chunk, n)) return false;
    if (!dec.feed(chunk, n)) return false;
    off += n; len -= n;
  }
  return dec.finish();
}

void overlaySprite(uint8_t* img, uint16_t w, uint16_t h, const uint8_t* sp, uint16_t sw, uint16_t sh, uint16_t y) {
  const uint32_t st = stride(w), sst = stride(sw);
  const int32_t x0 = ((int32_t)w - (int32_t)sw) >> 1;
  for (uint16_t sy = 0; sy < sh; sy++) {
    const uint32_t Y = (uint32_t)y + sy;
    if (Y >= h) continue;
    for (uint16_t sx = 0; sx < sw; sx++) {
      const int32_t X = x0 + sx;
      if (X < 0 || X >= (int32_t)w) continue;
      const uint8_t bit = (uint8_t)((sp[sy * sst + (sx >> 3)] >> (7 - (sx & 7))) & 1);
      uint8_t* p = img + Y * st + ((uint32_t)X >> 3);
      const uint8_t m = (uint8_t)(0x80 >> (X & 7));
      if (bit) *p |= m; else *p &= (uint8_t)~m;
    }
  }
}

}  // namespace ds
