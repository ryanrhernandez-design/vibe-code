// Declarations only, written from the real headers of the Seeed nRF52 board
// package, so the sketches can be syntax- and type-checked on a PC
// (check-sketches.sh). This proves the sketches agree with these
// declarations; it does not replace building for the board.
#pragma once
#include <stddef.h>
#include <stdint.h>
#include <string.h>
#define HIGH 1
#define LOW 0
#define INPUT 0
#define OUTPUT 1
#define INPUT_PULLUP 2
#define CHANGE 3
typedef enum _eAnalogReference { AR_DEFAULT, AR_INTERNAL, AR_INTERNAL_3_0, AR_INTERNAL_2_4, AR_INTERNAL_1_8, AR_INTERNAL_1_2, AR_VDD4 } eAnalogReference;
typedef void (*voidFuncPtr)(void);
uint32_t millis(void);
void delay(uint32_t ms);
void pinMode(uint32_t pin, uint32_t mode);
void digitalWrite(uint32_t pin, uint32_t value);
int digitalRead(uint32_t pin);
uint32_t analogRead(uint32_t pin);
void analogReference(eAnalogReference mode);
void analogReadResolution(int bits);
int attachInterrupt(uint32_t pin, voidFuncPtr callback, uint32_t mode);
#define digitalPinToInterrupt(p) (p)
static const uint8_t D0 = 0, D1 = 1, D2 = 2, D3 = 3, D4 = 4, D5 = 5, D6 = 6, D7 = 7, D8 = 8, D9 = 9, D10 = 10;
#define LED_RED (11)
#define VBAT_ENABLE (14)
#define PIN_VBAT (32)
#define PIN_SPI_MISO (9)
#define PIN_SPI_MOSI (10)
#define PIN_SPI_SCK (8)
struct Adafruit_USBD_CDC {
  void begin(uint32_t baud);
  size_t write(const uint8_t* buffer, size_t size);
  void flush(void);
  int available(void);
  int read(void);
  operator bool();
};
extern Adafruit_USBD_CDC Serial;
struct NRF_POWER_Type { volatile uint32_t USBREGSTATUS; };
extern NRF_POWER_Type* NRF_POWER;
#define POWER_USBREGSTATUS_VBUSDETECT_Msk (1UL)
