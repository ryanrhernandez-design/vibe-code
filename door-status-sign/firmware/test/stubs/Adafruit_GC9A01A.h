#pragma once
#include <Arduino.h>
class Adafruit_GC9A01A {
 public:
  Adafruit_GC9A01A(int16_t _CS, int16_t _DC, int16_t _RST = -1);
  void begin(uint32_t freq = 0);
  void setRotation(uint8_t r);
  void startWrite(void);
  void endWrite(void);
  void setAddrWindow(uint16_t x, uint16_t y, uint16_t w, uint16_t h);
  void writePixels(uint16_t* colors, uint32_t len, bool block = true, bool bigEndian = false);
  void fillScreen(uint16_t color);
  void setTextColor(uint16_t c);
  void setTextSize(uint8_t s);
  void setCursor(int16_t x, int16_t y);
  size_t print(const char* s);
};
