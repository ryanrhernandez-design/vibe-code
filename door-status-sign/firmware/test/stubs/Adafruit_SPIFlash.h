#pragma once
#include <Arduino.h>
struct SPIFlash_Device_t { uint32_t total_size; };
class Adafruit_FlashTransport {};
class Adafruit_FlashTransport_QSPI : public Adafruit_FlashTransport {
 public:
  Adafruit_FlashTransport_QSPI(void);
};
class Adafruit_SPIFlash {
 public:
  Adafruit_SPIFlash(Adafruit_FlashTransport* transport);
  bool begin(SPIFlash_Device_t const* flash_devs = NULL, size_t count = 1);
  uint32_t size(void);
  uint32_t readBuffer(uint32_t address, uint8_t* buffer, uint32_t len);
  uint32_t writeBuffer(uint32_t address, uint8_t const* buffer, uint32_t len);
  bool eraseSector(uint32_t sectorNumber);
};
