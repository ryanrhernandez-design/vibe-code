#include "ds_selector.h"
#include "ds_codec.h"
#include <string.h>

namespace ds {

static const uint16_t REQUEST_TIMEOUT_MS = 3000;
static const uint8_t REQUEST_TRIES = 3;           // the first attempt and two repeats
static const uint8_t SEQ_MAX = 127;               // 128..254 belong to an app using the tunnel

SelectorDevice::SelectorDevice(Hal& hal, PackStore& store, uint8_t* fb, const char* name, uint16_t w, uint16_t h)
    : Device(KIND_SELECTOR, hal, store, fb, w, h, name), signSink_(*this) {
  memset(&req_, 0, sizeof(req_));
}

void SelectorDevice::begin() {
  Device::begin();
  shown_ = 0xFF; footer_ = FOOTER_NONE; synced_ = 0xFF;
  if (packOk_) {
    shown_ = hdr_.defaultIndex;
    wake();
    redraw();
  }
}

void SelectorDevice::redraw() {
  if (packOk_ && shown_ < hdr_.count) render(shown_, footer_);
}

void SelectorDevice::setFooter(uint8_t footer) {
  if (footer_ == footer) return;
  footer_ = footer;
  redraw();
}

void SelectorDevice::wake() {
  const uint32_t now = hal_.millis();
  awakeSet_ = true;
  awakeUntil_ = now + (uint32_t)hdr_.screenSecs * 1000u;
  lightUntil_ = now + (uint32_t)hdr_.lightSecs * 1000u;
}

bool SelectorDevice::awake() { return awakeSet_ && timeBefore(hal_.millis(), awakeUntil_); }

bool SelectorDevice::lightGate() { return awakeSet_ && (int32_t)(lightUntil_ - hal_.millis()) >= 0; }

void SelectorDevice::select(uint8_t index) {
  shown_ = index;
  footer_ = FOOTER_SENDING;
  wake();
  redraw();
}

void SelectorDevice::turn(int detents) {
  if (!packOk_ || !detents) return;
  const int count = hdr_.count;
  const int from = shown_ < count ? shown_ : 0;
  select((uint8_t)((((from + detents) % count) + count) % count));
  timer_ = true;
  sendAt_ = hal_.millis() + hdr_.sendDelayMs;
}

void SelectorDevice::press() {
  if (!packOk_) return;
  if (shown_ >= hdr_.count) select(hdr_.defaultIndex);
  else wake();
  startSend();
}

void SelectorDevice::statusChosen(uint8_t index) {
  select(index);
  startSend();
}

void SelectorDevice::packCommitted() {
  const uint8_t index = shown_ < hdr_.count ? shown_ : hdr_.defaultIndex;
  synced_ = 0xFF;
  select(index);
  startSend();
}

void SelectorDevice::fillState(uint8_t* s) {
  s[2] = shown_;
  s[11] = sign_ ? 1 : 0;
  s[12] = synced_;
  s[13] = footer_;
}

void SelectorDevice::detach(Link& l) {
  if (relay_ == &l) relay_ = nullptr;
  Device::detach(l);
}

// ---- sending the choice to the sign ----
void SelectorDevice::closeRelay() {
  if (!relay_) return;
  reply(*relay_, T_EVT_RELAY_CLOSED, 0, nullptr, 0);
  relay_ = nullptr;
}

void SelectorDevice::startSend() {
  timer_ = false;
  if (!packOk_) return;
  if (sending_) { again_ = true; return; }   // one at a time; go again when this one is done
  sendIndex_ = shown_;
  sending_ = true;
  closeRelay();                              // the knob takes priority over a tunnel
  setFooter(FOOTER_SENDING);
  if (!sign_) { finishSend(FOOTER_NO_LINK, false); return; }
  request(T_GET_STATE, nullptr, 0, P_SEND_STATE);
}

void SelectorDevice::finishSend(uint8_t footer, bool keepFooter) {
  sending_ = false;
  if (!keepFooter) setFooter(footer);
  broadcastState();
  if (again_) { again_ = false; startSend(); }
}

void SelectorDevice::request(uint8_t type, const uint8_t* p, uint8_t n, Purpose purpose) {
  seq_ = (uint8_t)(seq_ >= SEQ_MAX ? 1 : seq_ + 1);
  req_.active = true;
  req_.type = type; req_.seq = seq_; req_.purpose = purpose;
  req_.len = n > sizeof(req_.payload) ? (uint8_t)sizeof(req_.payload) : n;
  if (req_.len) memcpy(req_.payload, p, req_.len);
  req_.tries = 0;
  transmit();
}

void SelectorDevice::transmit() {
  req_.tries++;
  req_.deadline = hal_.millis() + REQUEST_TIMEOUT_MS;
  if (sign_) sign_->send(signTx_, encodeFrame(signTx_, req_.type, req_.seq, req_.payload, req_.len));
}

void SelectorDevice::poll() {
  const uint32_t now = hal_.millis();
  if (timer_ && !timeBefore(now, sendAt_)) startSend();
  if (req_.active && !timeBefore(now, req_.deadline)) {
    if (sign_ && req_.tries < REQUEST_TRIES) transmit();
    else requestDone(nullptr);
  }
}

void SelectorDevice::requestDone(const Frame* f) {
  const Purpose purpose = req_.purpose;
  req_.active = false;
  DeviceState st;
  const bool gotState = f && f->type == T_STATE && f->len >= 16;
  if (gotState) parseState(f->payload, st);
  switch (purpose) {
    case P_SEND_STATE:
      if (!gotState) { finishSend(FOOTER_NO_LINK, false); return; }
      if (!st.packValid || st.configId != hdr_.configId) {
        synced_ = 0;
        finishSend(FOOTER_OUT_OF_SYNC, false);
        return;
      }
      synced_ = 1;
      request(T_SET_STATUS, &sendIndex_, 1, P_SEND_SET);
      return;
    case P_SEND_SET:
      if (!f || f->type != T_ACK) { finishSend(FOOTER_NO_LINK, false); return; }
      finishSend(FOOTER_ON_DOOR, shown_ != sendIndex_);   // the knob moved on meanwhile
      return;
    case P_PROBE:
      if (!gotState || !packOk_) return;
      if (!st.packValid || st.configId != hdr_.configId) {
        synced_ = 0;
        if (!sending_ && !timer_) setFooter(FOOTER_OUT_OF_SYNC);
        broadcastState();
        return;
      }
      signState(st);
      if (st.current == shown_ && !sending_ && !timer_ && footer_ != FOOTER_ON_DOOR) {
        setFooter(FOOTER_ON_DOOR);
        broadcastState();
      }
      return;
    default:
      return;
  }
}

// ---- the link to the sign ----
void SelectorDevice::signUp(Link& l) {
  sign_ = &l;
  signParser_.reset();
  broadcastState();
  if (!packOk_) return;
  if (footer_ == FOOTER_NO_LINK && shown_ < hdr_.count) { startSend(); return; }   // a choice made while out of reach
  if (!sending_) request(T_GET_STATE, nullptr, 0, P_PROBE);
}

void SelectorDevice::signDown() {
  if (!sign_) return;
  sign_ = nullptr;
  closeRelay();
  if (sending_) { req_.active = false; finishSend(FOOTER_NO_LINK, false); return; }
  req_.active = false;
  broadcastState();
}

void SelectorDevice::onSignBytes(const uint8_t* data, size_t len) {
  signParser_.push(data, len, signSink_);
  // Everything the sign sends is also passed up an open tunnel.
  for (size_t o = 0; relay_ && o < len; o += DS_MAX_PAYLOAD) {
    const size_t n = len - o < DS_MAX_PAYLOAD ? len - o : (size_t)DS_MAX_PAYLOAD;
    reply(*relay_, T_EVT_RELAY, 0, data + o, (uint16_t)n);
  }
}

void SelectorDevice::onSignFrame(const Frame& f) {
  if (f.seq == 0 || f.type >= 0xC0) {
    if (f.type == T_EVT_STATE && f.len >= 16) {
      DeviceState st;
      parseState(f.payload, st);
      signState(st);
    }
    return;
  }
  if (req_.active && f.seq == req_.seq) requestDone(&f);
}

// The sign reports changes made elsewhere (the app, say); follow them.
void SelectorDevice::signState(const DeviceState& st) {
  if (!packOk_ || !st.packValid) return;
  if (st.configId != hdr_.configId) {
    synced_ = 0;
    return;
  }
  synced_ = 1;
  if (sending_ || timer_) return;
  if (st.current < hdr_.count && st.current != shown_) {
    shown_ = st.current;
    footer_ = FOOTER_ON_DOOR;
    redraw();
    broadcastState();
  } else if (st.current == shown_ && footer_ == FOOTER_OUT_OF_SYNC) {
    setFooter(FOOTER_ON_DOOR);            // the sign has been given the same list again
    broadcastState();
  }
}

// ---- the tunnel that lets the app reach the sign through the selector ----
bool SelectorDevice::handleRelay(Link& l, const Frame& f) {
  switch (f.type) {
    case T_RELAY_OPEN:
      if (!sign_) { nak(l, f, NAK_NO_SIGN); return true; }
      if (sending_ || (relay_ && relay_ != &l)) { nak(l, f, NAK_BUSY); return true; }
      relay_ = &l;
      ack(l, f);
      return true;
    case T_RELAY_DATA:
      if (relay_ != &l || !sign_) { nak(l, f, NAK_BUSY); return true; }
      sign_->send(f.payload, f.len);
      ack(l, f);
      return true;
    case T_RELAY_CLOSE:
      if (relay_ == &l) relay_ = nullptr;
      ack(l, f);
      return true;
    default:
      return false;
  }
}

}  // namespace ds
