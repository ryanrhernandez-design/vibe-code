// Door status sign, prototype firmware for the SIGN.
//
// Board    Seeed XIAO nRF52840 (not the Sense), "Seeed nRF52 Boards" package
// Display  Good Display GDEY075T7, 7.5 in, 800 x 480, on a DESPI-C02 adapter
// Light    WS2812-type strip on the cell rail through a high-side switch
//
// NOT YET RUN ON HARDWARE. The behaviour lives in DoorSignCore, which is
// tested on a PC against the web app's simulator; this file and
// DoorSignBoard are the untested part. See firmware/README.md for wiring,
// libraries and the bring-up order.
#include <Arduino.h>
#include <SPI.h>
#include <GxEPD2_BW.h>
#include <DoorSignCore.h>
#include <DoorSignBoard.h>

// ---- wiring (XIAO pin names) ----
static const int8_t PIN_EPD_RST = D0, PIN_EPD_CS = D1, PIN_EPD_BUSY = D2, PIN_EPD_DC = D3;   // SCK = D8, MOSI = D10
static const int8_t PIN_PGOOD = D4;        // charger "power good", low when USB power is present; -1 if not wired
static const int8_t PIN_CHG = D5;          // charger "charging", low while charging; -1 if not wired
static const int8_t PIN_LED_DATA = D6;
static const int8_t PIN_LED_POWER = D7;    // high switches the strip's supply on; -1 if the strip is always powered

// ---- build settings ----
#define SIGN_NAME "DoorSign"               // Bluetooth name; the selector looks for exactly this
#define LED_COUNT 131                      // count the LEDs on the strip you fitted
#define LED_TYPE (NEO_GRB + NEO_KHZ800)
#define LED_MA_PER_CHANNEL 5               // WS2812C-2020: 5 mA. Ordinary WS2812B: 12 to 20 mA
#define LED_MAX_MA 700                     // the light is dimmed to stay under this total
#define BLE_FAST 0                         // 1: long Bluetooth packets, quicker uploads; back to 0 if Bluetooth then fails to start
#define RAM_PACK_BYTES 49152               // room for the list if the flash chip cannot be used

static GxEPD2_750_GDEY075T7 epd(PIN_EPD_CS, PIN_EPD_DC, PIN_EPD_RST, PIN_EPD_BUSY);
static dsb::LightStrip light(LED_COUNT, PIN_LED_DATA, LED_TYPE, PIN_LED_POWER, LED_MAX_MA, LED_MA_PER_CHANNEL);
static dsb::BoardStore<RAM_PACK_BYTES> storage;
static dsb::NusServer ble;
static dsb::UsbLink usb;
static uint8_t frame[(800 / 8) * 480];     // the screen image, 1 = ink

class SignHal : public ds::Hal {
 public:
  uint32_t millis() override { return ::millis(); }
  void battery(uint16_t& mv, uint8_t& pct, uint8_t& power) override { mv = mv_; pct = pct_; power = power_; }
  void begin() {
    dsb::batteryBegin();
    if (PIN_PGOOD >= 0) pinMode(PIN_PGOOD, INPUT_PULLUP);
    if (PIN_CHG >= 0) pinMode(PIN_CHG, INPUT_PULLUP);
    mv_ = dsb::batteryMillivolts();
    sample();
  }
  void service() {
    if (::millis() - last_ < 10000) return;
    last_ = ::millis();
    sample();
  }
 private:
  void sample() {
    const bool external = PIN_PGOOD >= 0 && digitalRead(PIN_PGOOD) == LOW;
    const bool charging = PIN_CHG >= 0 && digitalRead(PIN_CHG) == LOW;
    power_ = (uint8_t)((external ? 1 : 0) | (charging ? 2 : 0));
    mv_ = (uint16_t)((3UL * mv_ + dsb::batteryMillivolts()) / 4);
    // On USB power the pad shows the charger's output, not the cell, so the
    // level is only measured on battery. It reads low while the light is on.
    if (!external) pct_ = dsb::batteryPercent(mv_);
    else if (!charging) pct_ = 100;
  }
  uint16_t mv_ = 0;
  uint8_t pct_ = 100, power_ = 0;
  uint32_t last_ = 0;
};
static SignHal hal;

static ds::SignDevice& device() {
  static ds::SignDevice dev(hal, storage.begin(), frame, SIGN_NAME);
  return dev;
}

static void tellEveryone() { device().broadcastState(); }

static void service() {
  ds::SignDevice& dev = device();
  ble.service(dev, tellEveryone);
  usb.service(dev, tellEveryone);
  dev.poll();
  hal.service();
  light.set(dev.light());
  light.service();
}

// The panel takes a second or two to refresh. Keep the links and the light
// going meanwhile, so the light changes at once and uploads do not stall.
static void whileBusy(const void*) { service(); }

static void showFrame() {
  // The pack stores 1 = ink; the panel wants 1 = white, hence "invert".
  epd.writeImageForFullRefresh(frame, 0, 0, 800, 480, true, false, false);
  epd.refresh(false);                      // full refresh
  epd.hibernate();                         // the image stays with the panel unpowered
}

void setup() {
  Serial.begin(115200);
  hal.begin();
  light.begin();
  ds::SignDevice& dev = device();          // also starts the flash chip
  if (dsb::bluetoothBegin(SIGN_NAME, 2, 0, BLE_FAST)) {
    ble.begin(2);                          // the selector and the setup page at the same time
  } else {
    for (uint8_t i = 0; i < 20; i++) { digitalWrite(LED_RED, i & 1); delay(100); }   // USB still works
  }
  epd.init(0, true, 10, false);
  epd.setBusyCallback(whileBusy, nullptr);
  dev.begin();                             // shows the power-up status, or a test pattern if no list is stored
}

void loop() {
  service();
  if (device().takeScreenDirty()) showFrame();
  delay(light.service() ? 2 : 10);
}
