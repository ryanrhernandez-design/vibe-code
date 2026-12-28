// The part of the protocol both devices share: links, replies, the pack
// upload, read-back, light preview and the state report. Mirrors the
// simulated device in webapp/js/simdevice.js.
#pragma once
#include "ds_frame.h"
#include "ds_store.h"

namespace ds {

// One byte pipe to a peer: a Bluetooth connection or the USB serial port.
class Link {
 public:
  virtual ~Link() {}
  virtual void send(const uint8_t* data, size_t len) = 0;
  virtual uint16_t mtu() = 0;          // bytes per radio packet, reported in INFO
 private:
  friend class Device;
  FrameParser parser_;
  bool attached_ = false;
};

struct Light {
  bool on;
  uint8_t r, g, b;       // sRGB
  uint8_t level;         // scales the colour, 0..255
  uint8_t master;        // overall brightness from Settings, 0..255
};

struct DeviceState {
  bool packValid;
  uint8_t count, current;
  bool lightOn;
  uint32_t configId;
  uint16_t battMv;
  uint8_t battPct, link, synced, aux;
};
void parseState(const uint8_t* b16, DeviceState& s);

// What the board has to provide.
class Hal {
 public:
  virtual ~Hal() {}
  virtual uint32_t millis() = 0;
  // power: bit 0 external power present, bit 1 charging
  virtual void battery(uint16_t& mv, uint8_t& pct, uint8_t& power) = 0;
};

inline bool timeBefore(uint32_t now, uint32_t deadline) { return (int32_t)(deadline - now) > 0; }

class Device : protected FrameSink {
 public:
  Device(uint8_t kind, Hal& hal, PackStore& store, uint8_t* fb, uint16_t w, uint16_t h, const char* name);

  virtual void begin();                // load the stored pack, show the power-up status
  virtual void poll() {}               // call often from loop()

  void attach(Link& l);
  virtual void detach(Link& l);
  void onBytes(Link& l, const uint8_t* data, size_t len);

  Light light();                       // what the light should be showing now
  const uint8_t* frame() const { return fb_; }       // 1-bit screen image, 1 = ink
  bool takeScreenDirty() { const bool d = screenDirty_; screenDirty_ = false; return d; }

  bool hasPack() const { return packOk_; }
  const PackHeader& header() const { return hdr_; }
  uint8_t kind() const { return kind_; }
  uint16_t width() const { return w_; }
  uint16_t height() const { return h_; }
  uint8_t linkCount() const;
  void stateBytes(uint8_t* s16);
  void broadcastState();

 protected:
  void onFrame(const Frame& f) override;
  virtual void statusChosen(uint8_t index) = 0;      // SET_STATUS accepted
  virtual void packCommitted() = 0;                  // a new pack is in place
  virtual bool handleRelay(Link&, const Frame&) { return false; }
  virtual void fillState(uint8_t* s16) = 0;          // bytes 2, 11, 12, 13
  virtual uint8_t lightIndex() = 0;                  // which status the light follows
  virtual bool lightGate() { return true; }          // false: light off regardless

  void reply(Link& l, uint8_t type, uint8_t seq, const uint8_t* p, uint16_t n);
  void ack(Link& l, const Frame& f, const uint8_t* extra = nullptr, uint16_t n = 0);
  void nak(Link& l, const Frame& f, uint8_t code);
  bool render(uint8_t index, uint8_t spriteId);      // status image, plus a sprite, into fb_
  void renderNoPack();

  uint8_t kind_;
  Hal& hal_;
  PackStore& store_;
  uint8_t* fb_;
  uint16_t w_, h_;
  char name_[16];
  PackHeader hdr_;
  bool packOk_ = false;
  bool screenDirty_ = false;

 private:
  void handle(Link& l, const Frame& f);
  Link* links_[DS_MAX_LINKS];
  Link* cur_ = nullptr;
  uint8_t tx_[DS_FRAME_MAX];
  uint8_t sprite_[DS_SPRITE_BYTES];
  struct { bool active; uint32_t size, crc, next; } rx_;
  struct { bool active; uint8_t r, g, b, level; uint32_t until; } preview_;
  bool identify_ = false;
  uint32_t identifyUntil_ = 0;
};

}  // namespace ds
