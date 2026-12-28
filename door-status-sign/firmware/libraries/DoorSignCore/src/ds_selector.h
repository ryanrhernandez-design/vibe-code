// The desk selector: the knob picks a status, a pause (or a press) sends it
// to the sign, and the footer shows whether the sign has confirmed.
#pragma once
#include "ds_device.h"

namespace ds {

class SelectorDevice : public Device {
 public:
  SelectorDevice(Hal& hal, PackStore& store, uint8_t* fb, const char* name = "DoorSel",
                 uint16_t w = 240, uint16_t h = 240);
  void begin() override;
  void poll() override;                 // the send pause and request timeouts
  void detach(Link& l) override;

  // The knob.
  void turn(int detents);               // positive = next status; wraps round the list
  void press();                         // send now

  // The radio link to the sign. `l.send()` must write to the sign.
  void signUp(Link& l);
  void signDown();
  void onSignBytes(const uint8_t* data, size_t len);

  uint8_t shown() const { return shown_; }
  uint8_t footer() const { return footer_; }
  uint8_t synced() const { return synced_; }
  bool signLinked() const { return sign_ != nullptr; }
  bool awake();                         // false: the screen may be switched off

 protected:
  void statusChosen(uint8_t index) override;
  void packCommitted() override;
  bool handleRelay(Link& l, const Frame& f) override;
  void fillState(uint8_t* s) override;
  uint8_t lightIndex() override { return shown_; }
  bool lightGate() override;

 private:
  enum Purpose : uint8_t { P_NONE, P_SEND_STATE, P_SEND_SET, P_PROBE };
  struct SignSink : FrameSink {
    explicit SignSink(SelectorDevice& d) : d_(d) {}
    void onFrame(const Frame& f) override { d_.onSignFrame(f); }
    SelectorDevice& d_;
  };
  void wake();
  void select(uint8_t index);
  void setFooter(uint8_t footer);
  void redraw();
  void startSend();
  void finishSend(uint8_t footer, bool keepFooter);
  void closeRelay();
  void request(uint8_t type, const uint8_t* p, uint8_t n, Purpose purpose);
  void transmit();
  void requestDone(const Frame* f);     // nullptr: no answer
  void onSignFrame(const Frame& f);
  void signState(const DeviceState& st);

  uint8_t shown_ = 0xFF, footer_ = FOOTER_NONE, synced_ = 0xFF;
  Link* sign_ = nullptr;
  Link* relay_ = nullptr;
  FrameParser signParser_;
  SignSink signSink_;
  uint8_t signTx_[16];
  bool timer_ = false, sending_ = false, again_ = false;
  uint32_t sendAt_ = 0;
  uint8_t sendIndex_ = 0;
  bool awakeSet_ = false;
  uint32_t awakeUntil_ = 0, lightUntil_ = 0;
  struct { bool active; uint8_t type, seq, len, tries; Purpose purpose; uint8_t payload[4]; uint32_t deadline; } req_;
  uint8_t seq_ = 0;
};

}  // namespace ds
