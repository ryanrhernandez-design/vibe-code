#pragma once
#include <Arduino.h>
class TwoWire {
 public:
  void begin();
  uint8_t requestFrom(uint8_t address, size_t quantity, bool stopBit);
  uint8_t requestFrom(uint8_t address, size_t quantity);
  int read(void);
};
extern TwoWire Wire;
