#include "ds_codec.h"
#include <string.h>

namespace ds {

uint16_t crc16(const uint8_t* p, size_t n, uint16_t crc) {
  for (size_t i = 0; i < n; i++) {
    crc ^= (uint16_t)(p[i] << 8);
    for (uint8_t k = 0; k < 8; k++) crc = (crc & 0x8000) ? (uint16_t)((crc << 1) ^ 0x1021) : (uint16_t)(crc << 1);
  }
  return crc;
}

uint32_t crc32(const uint8_t* p, size_t n, uint32_t seed) {
  static const uint32_t nib[16] = {
    0x00000000, 0x1DB71064, 0x3B6E20C8, 0x26D930AC, 0x76DC4190, 0x6B6B51F4, 0x4DB26158, 0x5005713C,
    0xEDB88320, 0xF00F9344, 0xD6D6A3E8, 0xCB61B38C, 0x9B64C2B0, 0x86D3D2D4, 0xA00AE278, 0xBDBDF21C,
  };
  uint32_t crc = seed ^ 0xFFFFFFFFu;
  for (size_t i = 0; i < n; i++) {
    crc ^= p[i];
    crc = nib[crc & 0x0F] ^ (crc >> 4);
    crc = nib[crc & 0x0F] ^ (crc >> 4);
  }
  return crc ^ 0xFFFFFFFFu;
}

void ImageDecoder::begin(uint8_t* out, uint16_t w, uint16_t h) {
  out_ = out;
  st_ = stride(w);
  h_ = h;
  total_ = st_ * h;
  o_ = 0;
  method_ = -1;
  lit_ = run_ = 0;
  bad_ = false;
}

bool ImageDecoder::feed(const uint8_t* src, size_t n) {
  if (bad_) return false;
  for (size_t i = 0; i < n; i++) {
    const uint8_t b = src[i];
    if (method_ < 0) {
      method_ = b;
      if (method_ > 1) { bad_ = true; return false; }
      continue;
    }
    if (method_ == 0) {                       // raw: exactly total_ bytes
      if (o_ >= total_) { bad_ = true; return false; }
      out_[o_++] = b;
      continue;
    }
    if (o_ >= total_) continue;               // PackBits: bytes after a full image are ignored
    if (lit_) {
      out_[o_++] = b;
      lit_--;
    } else if (run_) {
      memset(out_ + o_, b, run_);
      o_ += run_;
      run_ = 0;
    } else if (b < 128) {
      lit_ = (uint16_t)(b + 1);
      if (o_ + lit_ > total_) { bad_ = true; return false; }
    } else if (b > 128) {
      run_ = (uint16_t)(257 - b);
      if (o_ + run_ > total_) { bad_ = true; return false; }
    }
  }
  return true;
}

bool ImageDecoder::finish() {
  if (bad_ || method_ < 0 || o_ != total_) return false;
  if (method_ == 1) {                         // undo "each row XOR the row above"
    for (uint32_t i = st_; i < total_; i++) out_[i] ^= out_[i - st_];
  }
  return true;
}

}  // namespace ds
