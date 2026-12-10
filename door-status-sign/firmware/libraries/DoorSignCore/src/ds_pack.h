// The "pack": one blob per device with every status, its light colour and its
// pre-rendered screen image. Layout: webapp/js/pack.js and firmware/PROTOCOL.md.
#pragma once
#include "ds_config.h"

namespace ds {

// Random-access bytes: a pack in RAM or in flash.
class BlobReader {
 public:
  virtual ~BlobReader() {}
  virtual uint32_t size() = 0;
  virtual bool read(uint32_t off, uint8_t* dst, uint32_t len) = 0;
};

struct PackHeader {
  uint8_t version, kind, count, defaultIndex;
  uint32_t configId;
  uint16_t imgW, imgH;
  uint8_t master, flags;
  uint16_t sendDelayMs, lightSecs, screenSecs;
  uint8_t spriteCount, entrySize;
  uint16_t headerSize;
  uint32_t spriteTableOff, srcOff, srcLen;
};

struct PackEntry {
  uint8_t r, g, b, level;
  bool lightOn;
  uint32_t imgOff, imgLen;
};

struct PackSprite {
  uint8_t id;
  uint16_t w, h, y;      // drawn centred left to right, top edge at y
  uint32_t off, len;
};

enum { PACK_HEADER = 40, PACK_ENTRY = 32, PACK_SPRITE = 16 };

bool packParseHeader(const uint8_t* b40, PackHeader& h);

/* Every check the web app's simulator makes before it accepts a pack:
 * structure and bounds, then that it is for this kind of device and screen. */
bool packValidate(BlobReader& blob, uint8_t kind, uint16_t imgW, uint16_t imgH, PackHeader& out);

bool packEntry(BlobReader& blob, const PackHeader& h, uint8_t index, PackEntry& e);
bool packSprite(BlobReader& blob, const PackHeader& h, uint8_t id, PackSprite& s);

// Decodes the encoded image at [off, off + len) into `out` (stride(w) * h bytes).
bool packDecodeImage(BlobReader& blob, uint32_t off, uint32_t len, uint8_t* out, uint16_t w, uint16_t h);

// Draws a decoded sprite over a decoded image, centred left to right.
void overlaySprite(uint8_t* img, uint16_t w, uint16_t h, const uint8_t* sp, uint16_t sw, uint16_t sh, uint16_t y);

}  // namespace ds
