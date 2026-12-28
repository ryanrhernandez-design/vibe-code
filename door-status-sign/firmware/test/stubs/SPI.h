#pragma once
#include <Arduino.h>
class SPIClass {
 public:
  void begin();
  void setPins(uint8_t uc_pinMISO, uint8_t uc_pinSCK, uint8_t uc_pinMOSI);
};
extern SPIClass SPI;
