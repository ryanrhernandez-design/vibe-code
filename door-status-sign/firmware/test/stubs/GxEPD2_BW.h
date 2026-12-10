#pragma once
#include <Arduino.h>
class GxEPD2_750_GDEY075T7 {
 public:
  GxEPD2_750_GDEY075T7(int16_t cs, int16_t dc, int16_t rst, int16_t busy);
  void init(uint32_t serial_diag_bitrate = 0);
  void init(uint32_t serial_diag_bitrate, bool initial, uint16_t reset_duration = 10, bool pulldown_rst_mode = false);
  void setBusyCallback(void (*busyCallback)(const void*), const void* busy_callback_parameter = 0);
  void writeImageForFullRefresh(const uint8_t bitmap[], int16_t x, int16_t y, int16_t w, int16_t h, bool invert = false, bool mirror_y = false, bool pgm = false);
  void refresh(bool partial_update_mode = false);
  void refresh(int16_t x, int16_t y, int16_t w, int16_t h);
  void hibernate();
};
