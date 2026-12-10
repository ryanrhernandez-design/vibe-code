#include "ds_device.h"
#include "ds_codec.h"
#include <string.h>

namespace ds {

void parseState(const uint8_t* b, DeviceState& s) {
  s.packValid = b[0] == 1; s.count = b[1]; s.current = b[2]; s.lightOn = b[3] == 1;
  s.configId = rd32(b + 4); s.battMv = rd16(b + 8); s.battPct = b[10];
  s.link = b[11]; s.synced = b[12]; s.aux = b[13];
}

Device::Device(uint8_t kind, Hal& hal, PackStore& store, uint8_t* fb, uint16_t w, uint16_t h, const char* name)
    : kind_(kind), hal_(hal), store_(store), fb_(fb), w_(w), h_(h) {
  memset(name_, 0, sizeof(name_));
  strncpy(name_, name, sizeof(name_) - 1);
  memset(&hdr_, 0, sizeof(hdr_));
  memset(links_, 0, sizeof(links_));
  memset(&rx_, 0, sizeof(rx_));
  memset(&preview_, 0, sizeof(preview_));
}

void Device::begin() {
  packOk_ = store_.valid() && packValidate(store_, kind_, w_, h_, hdr_);
  if (!packOk_) renderNoPack();
}

void Device::attach(Link& l) {
  if (l.attached_) return;
  for (uint8_t i = 0; i < DS_MAX_LINKS; i++) {
    if (!links_[i]) { links_[i] = &l; l.attached_ = true; l.parser_.reset(); return; }
  }
}

void Device::detach(Link& l) {
  for (uint8_t i = 0; i < DS_MAX_LINKS; i++) if (links_[i] == &l) links_[i] = nullptr;
  l.attached_ = false;
}

uint8_t Device::linkCount() const {
  uint8_t n = 0;
  for (uint8_t i = 0; i < DS_MAX_LINKS; i++) if (links_[i]) n++;
  return n;
}

void Device::onBytes(Link& l, const uint8_t* data, size_t len) {
  if (!l.attached_) return;
  Link* const outer = cur_;
  cur_ = &l;
  l.parser_.push(data, len, *this);
  cur_ = outer;
}

void Device::onFrame(const Frame& f) { if (cur_) handle(*cur_, f); }

void Device::reply(Link& l, uint8_t type, uint8_t seq, const uint8_t* p, uint16_t n) {
  if (n > DS_MAX_PAYLOAD) return;
  l.send(tx_, encodeFrame(tx_, type, seq, p, n));
}

void Device::ack(Link& l, const Frame& f, const uint8_t* extra, uint16_t n) {
  uint8_t p[8];
  if (n > sizeof(p) - 1) n = sizeof(p) - 1;
  p[0] = f.type;
  if (n) memcpy(p + 1, extra, n);
  reply(l, T_ACK, f.seq, p, (uint16_t)(n + 1));
}

void Device::nak(Link& l, const Frame& f, uint8_t code) {
  const uint8_t p[2] = { f.type, code };
  reply(l, T_NAK, f.seq, p, 2);
}

void Device::stateBytes(uint8_t* s) {
  memset(s, 0, 16);
  uint16_t mv = 0; uint8_t pct = 0, power = 0;
  hal_.battery(mv, pct, power);
  s[0] = packOk_ ? 1 : 0;
  s[1] = packOk_ ? hdr_.count : 0;
  s[2] = 0xFF;
  s[3] = light().on ? 1 : 0;
  wr32(s + 4, packOk_ ? hdr_.configId : 0);
  wr16(s + 8, mv);
  s[10] = pct;
  s[12] = 0xFF;
  s[13] = power;
  fillState(s);
}

void Device::broadcastState() {
  uint8_t s[16];
  stateBytes(s);
  for (uint8_t i = 0; i < DS_MAX_LINKS; i++) if (links_[i]) reply(*links_[i], T_EVT_STATE, 0, s, 16);
}

Light Device::light() {
  const uint32_t now = hal_.millis();
  Light off = { false, 0, 0, 0, 0, 0 };
  if (identify_) {
    if (timeBefore(now, identifyUntil_)) { Light l = { true, 255, 255, 255, 255, 255 }; return l; }
    identify_ = false;
  }
  if (preview_.active) {
    if (timeBefore(now, preview_.until)) {
      Light l = { true, preview_.r, preview_.g, preview_.b, preview_.level, (uint8_t)(packOk_ ? hdr_.master : 255) };
      return l;
    }
    preview_.active = false;
  }
  if (!packOk_) return off;
  PackEntry e;
  if (!packEntry(store_, hdr_, lightIndex(), e)) return off;
  Light l = { e.lightOn && lightGate(), e.r, e.g, e.b, e.level, hdr_.master };
  return l;
}

bool Device::render(uint8_t index, uint8_t spriteId) {
  screenDirty_ = true;
  PackEntry e;
  if (!packOk_ || !packEntry(store_, hdr_, index, e) || !packDecodeImage(store_, e.imgOff, e.imgLen, fb_, w_, h_)) {
    memset(fb_, 0, stride(w_) * h_);
    return false;
  }
  PackSprite s;
  if (spriteId && packSprite(store_, hdr_, spriteId, s) && stride(s.w) * s.h <= sizeof(sprite_) &&
      packDecodeImage(store_, s.off, s.len, sprite_, s.w, s.h)) {
    overlaySprite(fb_, w_, h_, sprite_, s.w, s.h, s.y);
  }
  return true;
}

// Shown until the first pack arrives: a border and a hatched block, which
// also proves the display works before the web app has been used.
void Device::renderNoPack() {
  const uint32_t st = stride(w_);
  memset(fb_, 0, st * h_);
  const uint16_t t = (uint16_t)(w_ / 100 + 2);
  for (uint16_t y = 0; y < h_; y++) {
    for (uint16_t x = 0; x < w_; x++) {
      const bool border = x < t || y < t || x >= w_ - t || y >= h_ - t;
      const bool block = x >= w_ / 4 && x < w_ - w_ / 4 && y >= h_ / 3 && y < h_ - h_ / 3 &&
                         (((uint32_t)x + y) / t) % 2 == 0;
      if (border || block) fb_[y * st + (x >> 3)] |= (uint8_t)(0x80 >> (x & 7));
    }
  }
  screenDirty_ = true;
}

void Device::handle(Link& l, const Frame& f) {
  switch (f.type) {
    case T_HELLO: {
      uint8_t b[36];
      memset(b, 0, sizeof(b));
      b[0] = DS_PROTO_VERSION; b[1] = kind_; b[2] = DS_FW_MAJOR; b[3] = DS_FW_MINOR;
      wr16(b + 4, DS_MAX_PAYLOAD); wr16(b + 6, l.mtu());
      wr16(b + 8, w_); wr16(b + 10, h_);
      b[12] = DS_MAX_STATUSES;
      wr32(b + 16, store_.capacity());
      memcpy(b + 20, name_, 15);
      reply(l, T_INFO, f.seq, b, sizeof(b));
      return;
    }
    case T_GET_STATE: {
      uint8_t s[16];
      stateBytes(s);
      reply(l, T_STATE, f.seq, s, 16);
      return;
    }
    case T_SET_STATUS:
      if (!packOk_) return nak(l, f, NAK_NO_PACK);
      if (f.len < 1 || f.payload[0] >= hdr_.count) return nak(l, f, NAK_BAD_ARG);
      {
        const uint8_t index = f.payload[0];   // the payload buffer is reused once we reply
        ack(l, f);
        statusChosen(index);
      }
      return;
    case T_PACK_BEGIN: {
      if (f.len < 12) return nak(l, f, NAK_BAD_ARG);
      const uint32_t size = rd32(f.payload), crc = rd32(f.payload + 4);
      if (size > store_.capacity()) return nak(l, f, NAK_TOO_BIG);
      if (size < PACK_HEADER) return nak(l, f, NAK_BAD_ARG);
      rx_.active = false;
      if (!store_.stageBegin(size)) return nak(l, f, NAK_STORAGE);
      rx_.active = true; rx_.size = size; rx_.crc = crc; rx_.next = 0;
      return ack(l, f);
    }
    case T_PACK_DATA: {
      if (!rx_.active) return nak(l, f, NAK_BAD_OFFSET);
      if (f.len < 5) return nak(l, f, NAK_BAD_ARG);
      const uint32_t off = rd32(f.payload);
      const uint32_t n = (uint32_t)f.len - 4;
      if (off == rx_.next) {
        if (n > rx_.size - off) return nak(l, f, NAK_BAD_ARG);
        if (!store_.stageWrite(off, f.payload + 4, n)) { rx_.active = false; return nak(l, f, NAK_STORAGE); }
        rx_.next += n;
      }
      uint8_t next[4];
      wr32(next, rx_.next);
      return ack(l, f, next, 4);
    }
    case T_PACK_END: {
      if (!rx_.active || rx_.next != rx_.size) return nak(l, f, NAK_BAD_OFFSET);
      rx_.active = false;
      BlobReader& st = store_.staged();
      uint32_t crc = 0, off = 0;
      uint8_t chunk[128];
      while (off < rx_.size) {
        const uint32_t n = rx_.size - off < sizeof(chunk) ? rx_.size - off : (uint32_t)sizeof(chunk);
        if (!st.read(off, chunk, n)) return nak(l, f, NAK_STORAGE);
        crc = crc32(chunk, n, crc);
        off += n;
      }
      if (crc != rx_.crc) return nak(l, f, NAK_CRC);
      PackHeader h;
      if (!packValidate(st, kind_, w_, h_, h)) return nak(l, f, NAK_BAD_PACK);
      if (!store_.commit(crc)) return nak(l, f, NAK_STORAGE);
      hdr_ = h;
      packOk_ = true;
      ack(l, f);
      packCommitted();
      return;
    }
    case T_PREVIEW_LIGHT: {
      if (f.len < 6) return nak(l, f, NAK_BAD_ARG);
      const uint16_t secs = rd16(f.payload + 4);
      preview_.active = secs != 0;
      preview_.r = f.payload[0]; preview_.g = f.payload[1]; preview_.b = f.payload[2];
      preview_.level = f.payload[3];
      preview_.until = hal_.millis() + (uint32_t)secs * 1000u;
      return ack(l, f);
    }
    case T_IDENTIFY:
      identify_ = true;
      identifyUntil_ = hal_.millis() + 1500;
      return ack(l, f);
    case T_PACK_READ: {
      if (!packOk_) return nak(l, f, NAK_NO_PACK);
      if (f.len < 6) return nak(l, f, NAK_BAD_ARG);
      const uint32_t off = rd32(f.payload);
      const uint32_t size = store_.size();
      if (off >= size) return nak(l, f, NAK_BAD_ARG);
      uint32_t n = rd16(f.payload + 4);
      if (n > DS_MAX_PAYLOAD - 4) n = DS_MAX_PAYLOAD - 4;
      if (n > size - off) n = size - off;
      uint8_t out[DS_MAX_PAYLOAD];
      wr32(out, off);
      if (!store_.read(off, out + 4, n)) return nak(l, f, NAK_STORAGE);
      return reply(l, T_PACK_CHUNK, f.seq, out, (uint16_t)(n + 4));
    }
    case T_RELAY_OPEN:
      if (!handleRelay(l, f)) nak(l, f, NAK_UNKNOWN);
      return;
    case T_RELAY_DATA:
      if (!handleRelay(l, f)) nak(l, f, NAK_BUSY);
      return;
    case T_RELAY_CLOSE:
      if (!handleRelay(l, f)) ack(l, f);
      return;
    default:
      return nak(l, f, NAK_UNKNOWN);
  }
}

}  // namespace ds
