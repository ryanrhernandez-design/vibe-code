// Link framing. Mirrors encodeFrame() and FrameParser in webapp/js/protocol.js.
//   D5 5A | LEN u16 | TYPE u8 | SEQ u8 | PAYLOAD | CRC16 u16
#pragma once
#include "ds_config.h"

namespace ds {

struct Frame {
  uint8_t type;
  uint8_t seq;
  const uint8_t* payload;
  uint16_t len;
};

class FrameSink {
 public:
  virtual ~FrameSink() {}
  virtual void onFrame(const Frame& f) = 0;
};

// Writes a whole frame into `out` (needs len + 8 bytes) and returns its size.
size_t encodeFrame(uint8_t* out, uint8_t type, uint8_t seq, const uint8_t* payload, uint16_t len);

/* Byte-stream parser. Feed it whatever arrives, in pieces of any size. It
 * calls the sink once per whole frame and resynchronises on the start bytes
 * after corruption. The payload pointer is only valid during the call. */
class FrameParser {
 public:
  void reset() { n_ = 0; }
  void push(const uint8_t* data, size_t len, FrameSink& sink);
  uint32_t errors = 0;
 private:
  void scan(FrameSink& sink);
  uint8_t buf_[DS_FRAME_MAX];
  uint16_t n_ = 0;
};

}  // namespace ds
