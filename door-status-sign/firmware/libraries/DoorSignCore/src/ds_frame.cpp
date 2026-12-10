#include "ds_frame.h"
#include "ds_codec.h"
#include <string.h>

namespace ds {

static const uint8_t SOF0 = 0xD5, SOF1 = 0x5A;

size_t encodeFrame(uint8_t* out, uint8_t type, uint8_t seq, const uint8_t* payload, uint16_t len) {
  const uint16_t n = (uint16_t)(len + 2);
  out[0] = SOF0; out[1] = SOF1;
  wr16(out + 2, n);
  out[4] = type; out[5] = seq;
  if (len) memcpy(out + 6, payload, len);
  wr16(out + 6 + len, crc16(out + 2, (size_t)len + 4));
  return (size_t)len + 8;
}

void FrameParser::scan(FrameSink& sink) {
  uint8_t* b = buf_;
  uint16_t i = 0;
  for (;;) {
    while (i < n_ && b[i] != SOF0) i++;
    if (n_ - i < 2) break;
    if (b[i + 1] != SOF1) { i++; continue; }
    if (n_ - i < 4) break;
    const uint16_t len = rd16(b + i + 2);
    if (len < 2 || len > DS_MAX_PAYLOAD + 2) { i++; errors++; continue; }
    if ((uint16_t)(n_ - i) < len + 6) break;
    if (rd16(b + i + 4 + len) != crc16(b + i + 2, (size_t)len + 2)) { i++; errors++; continue; }
    Frame f = { b[i + 4], b[i + 5], b + i + 6, (uint16_t)(len - 2) };
    sink.onFrame(f);
    i = (uint16_t)(i + len + 6);
  }
  if (i) { memmove(b, b + i, n_ - i); n_ = (uint16_t)(n_ - i); }
}

void FrameParser::push(const uint8_t* data, size_t len, FrameSink& sink) {
  while (len) {
    size_t room = (size_t)DS_FRAME_MAX - n_;
    if (!room) { n_ = 0; errors++; room = DS_FRAME_MAX; }   // cannot happen: scan() always frees space
    const size_t take = len < room ? len : room;
    memcpy(buf_ + n_, data, take);
    n_ = (uint16_t)(n_ + take);
    data += take; len -= take;
    scan(sink);
  }
}

}  // namespace ds
