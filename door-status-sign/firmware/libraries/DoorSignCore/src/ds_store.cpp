#include "ds_store.h"
#include "ds_codec.h"
#include <string.h>

namespace ds {

// ---- RAM ----
bool RamPackStore::read(uint32_t off, uint8_t* dst, uint32_t len) {
  if (len > size_ || off > size_ - len) return false;
  memcpy(dst, buf_[active_] + off, len);
  return true;
}
bool RamPackStore::stageBegin(uint32_t size) {
  if (size > cap_) return false;
  stageSize_ = size;
  return true;
}
bool RamPackStore::stageWrite(uint32_t off, const uint8_t* data, uint32_t len) {
  if (len > stageSize_ || off > stageSize_ - len) return false;
  memcpy(buf_[active_ ^ 1] + off, data, len);
  return true;
}
bool RamPackStore::Stage::read(uint32_t off, uint8_t* dst, uint32_t len) {
  if (len > s_.stageSize_ || off > s_.stageSize_ - len) return false;
  memcpy(dst, s_.buf_[s_.active_ ^ 1] + off, len);
  return true;
}
bool RamPackStore::commit(uint32_t) {
  if (!stageSize_) return false;
  active_ ^= 1;
  size_ = stageSize_;
  stageSize_ = 0;
  return true;
}

// ---- flash ----
// Record, 24 bytes: "DSST" | seq u32 | slot u8, 3 zero bytes | size u32 | pack crc u32 | crc32 of the first 20 bytes
enum { RECORD = 24 };

bool FlashPackStore::readRecord(uint8_t which, uint32_t& seq, uint8_t& slot, uint32_t& size, uint32_t& crc) {
  uint8_t r[RECORD];
  if (!dev_.read((uint32_t)which * SECTOR, r, RECORD)) return false;
  if (r[0] != 'D' || r[1] != 'S' || r[2] != 'S' || r[3] != 'T') return false;
  if (rd32(r + 20) != crc32(r, 20)) return false;
  seq = rd32(r + 4); slot = r[8]; size = rd32(r + 12); crc = rd32(r + 16);
  return slot <= 1 && size >= PACK_HEADER && size <= capacity();
}

bool FlashPackStore::begin() {
  size_ = 0; stageSize_ = 0; seq_ = 0; active_ = 0; lastRecord_ = 1;
  // Newest record first; fall back to the older one if its pack does not check out.
  uint32_t seq[2] = { 0, 0 }, size[2] = { 0, 0 }, crc[2] = { 0, 0 };
  uint8_t slot[2] = { 0, 0 };
  bool ok[2];
  for (uint8_t i = 0; i < 2; i++) ok[i] = readRecord(i, seq[i], slot[i], size[i], crc[i]);
  for (uint8_t pass = 0; pass < 2; pass++) {
    int pick = -1;
    for (uint8_t i = 0; i < 2; i++) if (ok[i] && (pick < 0 || seq[i] > seq[pick])) pick = i;
    if (pick < 0) break;
    uint32_t c = 0, off = 0;
    uint8_t chunk[128];
    bool good = true;
    while (off < size[pick]) {
      const uint32_t n = size[pick] - off < sizeof(chunk) ? size[pick] - off : (uint32_t)sizeof(chunk);
      if (!dev_.read(slotBase(slot[pick]) + off, chunk, n)) { good = false; break; }
      c = crc32(chunk, n, c);
      off += n;
    }
    if (good && c == crc[pick]) {
      active_ = slot[pick]; size_ = size[pick]; seq_ = seq[pick]; lastRecord_ = (uint8_t)pick;
      return true;
    }
    ok[pick] = false;
  }
  // Nothing usable. Keep counting above anything already written.
  for (uint8_t i = 0; i < 2; i++) if (seq[i] > seq_) seq_ = seq[i];
  return true;
}

bool FlashPackStore::read(uint32_t off, uint8_t* dst, uint32_t len) {
  if (len > size_ || off > size_ - len) return false;
  return dev_.read(slotBase(active_) + off, dst, len);
}

bool FlashPackStore::stageBegin(uint32_t size) {
  if (size > capacity()) return false;
  stageSize_ = 0;
  const uint8_t slot = size_ ? (uint8_t)(active_ ^ 1) : 0;
  const uint32_t first = slotBase(slot) / SECTOR;
  for (uint32_t s = 0; s < (size + SECTOR - 1) / SECTOR; s++) if (!dev_.eraseSector(first + s)) return false;
  stageSize_ = size;
  return true;
}

bool FlashPackStore::stageWrite(uint32_t off, const uint8_t* data, uint32_t len) {
  if (len > stageSize_ || off > stageSize_ - len) return false;
  const uint8_t slot = size_ ? (uint8_t)(active_ ^ 1) : 0;
  return dev_.program(slotBase(slot) + off, data, len);
}

bool FlashPackStore::Stage::read(uint32_t off, uint8_t* dst, uint32_t len) {
  if (len > s_.stageSize_ || off > s_.stageSize_ - len) return false;
  const uint8_t slot = s_.size_ ? (uint8_t)(s_.active_ ^ 1) : 0;
  return s_.dev_.read(s_.slotBase(slot) + off, dst, len);
}

bool FlashPackStore::commit(uint32_t crc) {
  if (!stageSize_) return false;
  const uint8_t slot = size_ ? (uint8_t)(active_ ^ 1) : 0;
  const uint8_t which = (uint8_t)(lastRecord_ ^ 1);     // overwrite the older record
  uint8_t r[RECORD];
  memset(r, 0, sizeof(r));
  r[0] = 'D'; r[1] = 'S'; r[2] = 'S'; r[3] = 'T';
  wr32(r + 4, seq_ + 1);
  r[8] = slot;
  wr32(r + 12, stageSize_);
  wr32(r + 16, crc);
  wr32(r + 20, crc32(r, 20));
  if (!dev_.eraseSector(which) || !dev_.program((uint32_t)which * SECTOR, r, RECORD)) return false;
  uint8_t back[RECORD];
  if (!dev_.read((uint32_t)which * SECTOR, back, RECORD) || memcmp(back, r, RECORD) != 0) return false;
  seq_++;
  lastRecord_ = which;
  active_ = slot;
  size_ = stageSize_;
  stageSize_ = 0;
  return true;
}

}  // namespace ds
