// Checksums and the 1-bit image coding. Mirrors webapp/js/codec.js.
#pragma once
#include "ds_config.h"

namespace ds {

// CRC-16/CCITT-FALSE: polynomial 0x1021, initial value 0xFFFF, no reflection.
uint16_t crc16(const uint8_t* p, size_t n, uint16_t crc = 0xFFFF);
// CRC-32 (IEEE 802.3). Pass the previous result as `seed` to continue a run.
uint32_t crc32(const uint8_t* p, size_t n, uint32_t seed = 0);

inline uint16_t rd16(const uint8_t* p) { return (uint16_t)(p[0] | (p[1] << 8)); }
inline uint32_t rd32(const uint8_t* p) {
  return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}
inline void wr16(uint8_t* p, uint16_t v) { p[0] = (uint8_t)v; p[1] = (uint8_t)(v >> 8); }
inline void wr32(uint8_t* p, uint32_t v) {
  p[0] = (uint8_t)v; p[1] = (uint8_t)(v >> 8); p[2] = (uint8_t)(v >> 16); p[3] = (uint8_t)(v >> 24);
}
inline uint32_t stride(uint16_t w) { return ((uint32_t)w + 7u) >> 3; }

/* Decodes one encoded image into a caller-owned buffer of stride(w) * h
 * bytes: rows top to bottom, most significant bit leftmost, 1 = ink.
 * The encoded bytes can be fed in pieces of any size, so a large image can
 * be read out of flash through a small buffer. */
class ImageDecoder {
 public:
  void begin(uint8_t* out, uint16_t w, uint16_t h);
  bool feed(const uint8_t* src, size_t n);   // false: the data is malformed
  bool finish();                              // false: malformed or too short
 private:
  uint8_t* out_ = nullptr;
  uint32_t total_ = 0, o_ = 0, st_ = 0;
  uint16_t h_ = 0;
  int16_t method_ = -1;
  uint16_t lit_ = 0, run_ = 0;
  bool bad_ = false;
};

}  // namespace ds
