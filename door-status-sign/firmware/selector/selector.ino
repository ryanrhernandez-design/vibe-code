// Door status sign, prototype firmware for the desk SELECTOR.
//
// Board    Seeed XIAO nRF52840 (not the Sense) on a Seeed Round Display for XIAO
// Knob     24-pole magnet ring read by two Hall latches
// Light    SK6812 side-emitting strip inside the cup, under the translucent bezel
//
// NOT YET RUN ON HARDWARE. The behaviour lives in DoorSignCore, which is
// tested on a PC against the web app's simulator; this file and
// DoorSignBoard are the untested part. See firmware/README.md for wiring,
// libraries and the bring-up order.
//
// Round Display switches: slide switch ON; KE position 1 OFF (frees D0),
// KE position 2 ON (D6 drives the backlight). No SD card fitted.
#include <Arduino.h>
#include <SPI.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_GC9A01A.h>
#include <DoorSignCore.h>
#include <DoorSignBoard.h>

// ---- wiring (XIAO pin names) ----
static const int8_t PIN_HALL_A = D0, PIN_HALL_B = D2;
static const int8_t PIN_LCD_CS = D1, PIN_LCD_DC = D3;      // SCK = D8, MOSI = D10
static const int8_t PIN_BACKLIGHT = D6, PIN_TOUCH_INT = D7;
static const int8_t PIN_LED_DATA = D9;
static const uint8_t PIN_UNUSED_MISO = 21;                 // P0.16: connected to nothing on the plain XIAO nRF52840

// ---- build settings ----
#define SELECTOR_NAME "DoorSel"
#define SIGN_NAME "DoorSign"               // the sign this selector connects to
#define KNOB_REVERSE 0                     // 1 if clockwise goes backwards through the list
#define KNOB_EDGES_PER_DETENT 2
#define LCD_ROTATION 0                     // 0..3: which way up the round display sits
#define COLOR_PAPER 0xE71C                 // RGB565 background, light grey like the product's reflective display
#define COLOR_INK 0x0841
#define LED_COUNT 22                       // count the LEDs on the strip you fitted
#define LED_TYPE (NEO_GRB + NEO_KHZ800)
#define LED_MA_PER_CHANNEL 12
#define LED_MAX_MA 250
#define BLE_FAST 0                         // 1: long Bluetooth packets; back to 0 if Bluetooth then fails to start
#define RAM_PACK_BYTES 32768               // room for the list if the flash chip cannot be used
#define TOUCH_ADDR 0x2E                    // CHSC6X touch controller

static Adafruit_GC9A01A tft(PIN_LCD_CS, PIN_LCD_DC);
static dsb::LightStrip light(LED_COUNT, PIN_LED_DATA, LED_TYPE, -1, LED_MAX_MA, LED_MA_PER_CHANNEL);
static dsb::BoardStore<RAM_PACK_BYTES> storage;
static dsb::NusServer ble;
static dsb::SignLink signLink;
static dsb::UsbLink usb;
static ds::Quadrature knob(KNOB_EDGES_PER_DETENT);
static uint8_t frame[(240 / 8) * 240];     // the screen image, 1 = ink

class SelectorHal : public ds::Hal {
 public:
  uint32_t millis() override { return ::millis(); }
  void battery(uint16_t& mv, uint8_t& pct, uint8_t& power) override { mv = mv_; pct = pct_; power = power_; }
  void begin() { dsb::batteryBegin(); mv_ = dsb::batteryMillivolts(); sample(); }
  void service() {
    if (::millis() - last_ < 10000) return;
    last_ = ::millis();
    sample();
  }
 private:
  void sample() {
    const bool usbPower = (NRF_POWER->USBREGSTATUS & POWER_USBREGSTATUS_VBUSDETECT_Msk) != 0;
    power_ = usbPower ? 1 : 0;
    mv_ = (uint16_t)((3UL * mv_ + dsb::batteryMillivolts()) / 4);
    pct_ = usbPower ? 100 : dsb::batteryPercent(mv_);
  }
  uint16_t mv_ = 0;
  uint8_t pct_ = 100, power_ = 0;
  uint32_t last_ = 0;
};
static SelectorHal hal;

static ds::SelectorDevice& device() {
  static ds::SelectorDevice dev(hal, storage.begin(), frame, SELECTOR_NAME);
  return dev;
}

static void tellEveryone() { device().broadcastState(); }

static void hallChanged() { knob.update(digitalRead(PIN_HALL_A) == HIGH, digitalRead(PIN_HALL_B) == HIGH); }

// True once per touch: the controller holds its interrupt line low while a
// finger is on the glass. Its report is read (and discarded) as Seeed's own
// code does, in case the line is only released by reading.
static bool tapped() {
  static uint32_t lastLow = 0;
  static bool down = false;
  const uint32_t now = millis();
  if (digitalRead(PIN_TOUCH_INT) == LOW) {
    uint8_t report[5];
    if (Wire.requestFrom((uint8_t)TOUCH_ADDR, (uint8_t)5) == 5) for (uint8_t i = 0; i < 5; i++) report[i] = (uint8_t)Wire.read();
    (void)report;
    lastLow = now;
    if (!down) { down = true; return true; }
  } else if (down && now - lastLow > 150) {
    down = false;
  }
  return false;
}

static void drawFrame() {
  static uint16_t line[240];
  tft.startWrite();
  tft.setAddrWindow(0, 0, 240, 240);
  for (uint16_t y = 0; y < 240; y++) {
    const uint8_t* row = frame + y * 30;
    for (uint16_t x = 0; x < 240; x++) line[x] = (row[x >> 3] & (0x80 >> (x & 7))) ? COLOR_INK : COLOR_PAPER;
    tft.writePixels(line, 240);
  }
  tft.endWrite();
}

static void drawNoList() {
  tft.fillScreen(COLOR_PAPER);
  tft.setTextColor(COLOR_INK);
  tft.setTextSize(2);
  tft.setCursor(42, 92);  tft.print("No list yet.");
  tft.setCursor(30, 122); tft.print("Open the setup");
  tft.setCursor(30, 146); tft.print("page and Send.");
}

void setup() {
  Serial.begin(115200);
  hal.begin();
  pinMode(PIN_BACKLIGHT, OUTPUT);
  digitalWrite(PIN_BACKLIGHT, LOW);
  pinMode(PIN_TOUCH_INT, INPUT_PULLUP);
  pinMode(PIN_HALL_A, INPUT);
  pinMode(PIN_HALL_B, INPUT);
  Wire.begin();

  // The display only needs clock and data out. Move the SPI input off D9 so
  // that pin is free for the light.
  SPI.setPins(PIN_UNUSED_MISO, PIN_SPI_SCK, PIN_SPI_MOSI);
  tft.begin();
  tft.setRotation(LCD_ROTATION);
  light.begin();

  ds::SelectorDevice& dev = device();      // also starts the flash chip
  if (dsb::bluetoothBegin(SELECTOR_NAME, 1, 1, BLE_FAST)) {
    ble.begin(1);                          // the setup page
    signLink.begin(SIGN_NAME);             // and our own connection to the sign
  } else {
    for (uint8_t i = 0; i < 20; i++) { digitalWrite(LED_RED, i & 1); delay(100); }   // USB still works
  }
  dev.begin();
  if (!dev.hasPack()) { drawNoList(); dev.takeScreenDirty(); digitalWrite(PIN_BACKLIGHT, HIGH); }

  knob.reset(digitalRead(PIN_HALL_A) == HIGH, digitalRead(PIN_HALL_B) == HIGH);
  attachInterrupt(digitalPinToInterrupt(PIN_HALL_A), hallChanged, CHANGE);
  attachInterrupt(digitalPinToInterrupt(PIN_HALL_B), hallChanged, CHANGE);
}

void loop() {
  ds::SelectorDevice& dev = device();
  ble.service(dev, tellEveryone);
  usb.service(dev, tellEveryone);
  signLink.service(dev);

  const int steps = knob.take();
  if (steps) dev.turn(KNOB_REVERSE ? -steps : steps);
  if (tapped()) dev.press();

  dev.poll();
  hal.service();
  if (dev.hasPack()) {
    if (dev.takeScreenDirty()) drawFrame();
    digitalWrite(PIN_BACKLIGHT, dev.awake() ? HIGH : LOW);
  }
  light.set(dev.light());
  delay(light.service() ? 2 : 5);
}
