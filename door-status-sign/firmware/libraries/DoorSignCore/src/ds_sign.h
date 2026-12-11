// The door sign: shows the chosen status and keeps its light on for it.
#pragma once
#include "ds_device.h"

namespace ds {

class SignDevice : public Device {
 public:
  SignDevice(Hal& hal, PackStore& store, uint8_t* fb, const char* name = "DoorSign",
             uint16_t w = 800, uint16_t h = 480)
      : Device(KIND_SIGN, hal, store, fb, w, h, name) {}
  void begin() override;
  void poll() override;                 // adds or removes the low-battery badge
  uint8_t current() const { return current_; }
 protected:
  void statusChosen(uint8_t index) override { apply(index); }
  void packCommitted() override;
  void fillState(uint8_t* s) override;
  uint8_t lightIndex() override { return current_; }
 private:
  void apply(uint8_t index);
  bool lowBattery();
  uint8_t current_ = 0xFF;
  bool lowShown_ = false;
  uint32_t nextBattCheck_ = 0;
};

}  // namespace ds
