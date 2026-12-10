#include "ds_sign.h"

namespace ds {

bool SignDevice::lowBattery() {
  uint16_t mv; uint8_t pct, power;
  hal_.battery(mv, pct, power);
  return pct <= DS_LOW_BATT_PCT;
}

void SignDevice::begin() {
  Device::begin();
  current_ = 0xFF;
  if (packOk_) apply(hdr_.defaultIndex);
}

void SignDevice::apply(uint8_t index) {
  current_ = index;
  lowShown_ = lowBattery();
  render(index, lowShown_ ? SPRITE_LOW_BATT : 0);
  broadcastState();
}

void SignDevice::packCommitted() {
  apply(current_ < hdr_.count ? current_ : hdr_.defaultIndex);
}

void SignDevice::poll() {
  const uint32_t now = hal_.millis();
  if (timeBefore(now, nextBattCheck_)) return;
  nextBattCheck_ = now + 60000;
  if (packOk_ && current_ < hdr_.count && lowBattery() != lowShown_) {
    lowShown_ = !lowShown_;
    render(current_, lowShown_ ? SPRITE_LOW_BATT : 0);
  }
}

void SignDevice::fillState(uint8_t* s) {
  s[2] = current_;
  s[11] = linkCount();
}

}  // namespace ds
