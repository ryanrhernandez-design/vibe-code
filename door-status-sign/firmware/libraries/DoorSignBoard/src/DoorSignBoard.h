// Board support shared by the sign and selector sketches (Seeed XIAO
// nRF52840, "Seeed nRF52 Boards" package). Everything here talks to real
// hardware and HAS NOT BEEN RUN ON A BOARD: see firmware/README.md.
#pragma once
#include <Arduino.h>
#include <bluefruit.h>
#include <Adafruit_NeoPixel.h>
#include <Adafruit_SPIFlash.h>
#include <DoorSignCore.h>

namespace dsb {

// ---------------------------------------------------------------- byte ring
// One writer (a Bluetooth callback task) and one reader (loop()).
template <uint16_t N>
class ByteRing {
 public:
  void put(const uint8_t* d, uint16_t n) {
    uint16_t h = head_;
    const uint16_t room = (uint16_t)((tail_ + N - h - 1) % N);
    if (n > room) { dropped += (uint32_t)(n - room); n = room; }
    for (uint16_t i = 0; i < n; i++) { buf_[h] = d[i]; h = (uint16_t)((h + 1) % N); }
    head_ = h;
  }
  uint16_t get(uint8_t* d, uint16_t max) {
    uint16_t t = tail_, n = 0;
    const uint16_t h = head_;
    while (t != h && n < max) { d[n++] = buf_[t]; t = (uint16_t)((t + 1) % N); }
    tail_ = t;
    return n;
  }
  void clear() { tail_ = head_; }
  volatile uint32_t dropped = 0;
 private:
  uint8_t buf_[N];
  volatile uint16_t head_ = 0, tail_ = 0;
};

inline uint16_t connPayload(uint16_t conn) {
  BLEConnection* c = Bluefruit.Connection(conn);
  const uint16_t mtu = c ? c->getMtu() : 23;
  return (uint16_t)(mtu > 23 ? mtu - 3 : 20);
}

// --------------------------------------------- the device as a peripheral
// The Nordic UART service, written out by hand rather than with BLEUart so
// that bytes from two connected centrals (the selector and the setup page)
// stay separate.
class BleLink : public ds::Link {
 public:
  void send(const uint8_t* data, size_t len) override {
    if (!up || !tx || !tx->notifyEnabled(conn)) return;
    const uint16_t piece = connPayload(conn);
    for (size_t o = 0; o < len; o += piece) {
      const uint16_t n = (uint16_t)(len - o < piece ? len - o : piece);
      for (uint8_t tries = 0; !tx->notify(conn, data + o, n); tries++) {
        if (!up || tries >= 10) return;            // each try already waits for a free packet
      }
    }
  }
  uint16_t mtu() override { return connPayload(conn); }
  volatile uint16_t conn = BLE_CONN_HANDLE_INVALID;
  volatile bool up = false;
  volatile uint8_t generation = 0;                 // bumped on every connect
  uint8_t seen = 0;
  bool attached = false;
  ByteRing<1024> rx;
  BLECharacteristic* tx = nullptr;
};

class NusServer {
 public:
  enum { MAX_LINKS = 2 };
  NusServer() : svc_(BLEUART_UUID_SERVICE), rxd_(BLEUART_UUID_CHR_RXD), txd_(BLEUART_UUID_CHR_TXD) { self() = this; }

  // Call after Bluefruit.begin() and Bluefruit.setName().
  void begin(uint8_t connections) {
    max_ = connections > MAX_LINKS ? (uint8_t)MAX_LINKS : connections;
    for (uint8_t i = 0; i < MAX_LINKS; i++) links[i].tx = &txd_;
    Bluefruit.Periph.setConnectCallback(onConnect);
    Bluefruit.Periph.setDisconnectCallback(onDisconnect);
    svc_.begin();
    rxd_.setProperties(CHR_PROPS_WRITE | CHR_PROPS_WRITE_WO_RESP);
    rxd_.setPermission(SECMODE_NO_ACCESS, SECMODE_OPEN);
    rxd_.setMaxLen(244);
    rxd_.setWriteCallback(onWrite, true);
    rxd_.begin();
    txd_.setProperties(CHR_PROPS_NOTIFY);
    txd_.setPermission(SECMODE_OPEN, SECMODE_NO_ACCESS);
    txd_.setMaxLen(244);
    txd_.begin();
    Bluefruit.Advertising.addFlags(BLE_GAP_ADV_FLAGS_LE_ONLY_GENERAL_DISC_MODE);
    Bluefruit.Advertising.addService(svc_);
    Bluefruit.Advertising.addName();               // "DoorSign" just fits beside the 128-bit UUID
    Bluefruit.ScanResponse.addName();
    Bluefruit.Advertising.restartOnDisconnect(true);
    Bluefruit.Advertising.setInterval(160, 640);   // 100 ms for 30 s, then 400 ms (units of 0.625 ms)
    Bluefruit.Advertising.setFastTimeout(30);
    Bluefruit.Advertising.start(0);
  }

  // Call from loop(). `changed` runs after a link is added or removed.
  template <class Changed>
  void service(ds::Device& dev, Changed changed) {
    uint8_t buf[128];
    for (uint8_t i = 0; i < MAX_LINKS; i++) {
      BleLink& l = links[i];
      const uint8_t gen = l.generation;
      const bool up = l.up;
      if (l.attached && (!up || gen != l.seen)) { dev.detach(l); l.attached = false; changed(); }
      if (up && !l.attached) { l.seen = gen; dev.attach(l); l.attached = true; changed(); }
      for (uint16_t n; l.attached && (n = l.rx.get(buf, sizeof(buf))) != 0;) dev.onBytes(l, buf, n);
    }
  }

  uint8_t connected() const {
    uint8_t n = 0;
    for (uint8_t i = 0; i < MAX_LINKS; i++) if (links[i].up) n++;
    return n;
  }

  BleLink links[MAX_LINKS];

 private:
  static NusServer*& self() { static NusServer* s = nullptr; return s; }
  static void onConnect(uint16_t conn) {
    NusServer* s = self();
    for (uint8_t i = 0; i < s->max_; i++) {
      BleLink& l = s->links[i];
      if (l.up) continue;
      l.rx.clear();
      l.conn = conn;
      l.generation++;
      l.up = true;
      break;
    }
    if (s->connected() < s->max_) Bluefruit.Advertising.start(0);   // room for the other central
  }
  static void onDisconnect(uint16_t conn, uint8_t) {
    NusServer* s = self();
    for (uint8_t i = 0; i < MAX_LINKS; i++) if (s->links[i].up && s->links[i].conn == conn) s->links[i].up = false;
  }
  static void onWrite(uint16_t conn, BLECharacteristic*, uint8_t* data, uint16_t len) {
    NusServer* s = self();
    for (uint8_t i = 0; i < MAX_LINKS; i++) if (s->links[i].up && s->links[i].conn == conn) s->links[i].rx.put(data, len);
  }
  BLEService svc_;
  BLECharacteristic rxd_, txd_;
  uint8_t max_ = 1;
};

// ----------------------------------------------- the selector as a central
// Finds the sign by its name and its UART service, connects and stays
// connected. Bytes from the sign are queued for loop().
class SignLink : public ds::Link {
 public:
  SignLink() { self() = this; }

  // Call after Bluefruit.begin(). `name` is the sign's Bluetooth name.
  void begin(const char* name) {
    strncpy(name_, name, sizeof(name_) - 1);
    uart_.begin();
    uart_.setRxCallback(onRx);
    Bluefruit.Central.setConnectCallback(onConnect);
    Bluefruit.Central.setDisconnectCallback(onDisconnect);
    Bluefruit.Scanner.setRxCallback(onScan);
    Bluefruit.Scanner.restartOnDisconnect(true);
    Bluefruit.Scanner.setInterval(160, 80);        // listen 50 ms in every 100 ms
    Bluefruit.Scanner.useActiveScan(false);
    Bluefruit.Scanner.start(0);
  }

  void send(const uint8_t* data, size_t len) override { if (up) uart_.write(data, len); }
  uint16_t mtu() override { return connPayload(conn_); }

  // Call from loop().
  void service(ds::SelectorDevice& sel) {
    uint8_t buf[128];
    const uint8_t gen = generation_;
    const bool isUp = up;
    if (told_ && (!isUp || gen != seen_)) { sel.signDown(); told_ = false; }
    if (isUp && !told_) { seen_ = gen; rx_.clear(); sel.signUp(*this); told_ = true; }
    for (uint16_t n; told_ && (n = rx_.get(buf, sizeof(buf))) != 0;) sel.onSignBytes(buf, n);
  }

  volatile bool up = false;

 private:
  static SignLink*& self() { static SignLink* s = nullptr; return s; }
  static void onScan(ble_gap_evt_adv_report_t* report) {
    SignLink* s = self();
    uint8_t name[32];
    memset(name, 0, sizeof(name));
    uint8_t n = Bluefruit.Scanner.parseReportByType(report, BLE_GAP_AD_TYPE_COMPLETE_LOCAL_NAME, name, sizeof(name) - 1);
    if (!n) n = Bluefruit.Scanner.parseReportByType(report, BLE_GAP_AD_TYPE_SHORT_LOCAL_NAME, name, sizeof(name) - 1);
    if (n && strcmp((const char*)name, s->name_) == 0 && Bluefruit.Scanner.checkReportForService(report, s->uart_)) {
      Bluefruit.Central.connect(report);
    } else {
      Bluefruit.Scanner.resume();
    }
  }
  static void onConnect(uint16_t conn) {
    SignLink* s = self();
    if (!s->uart_.discover(conn) || !s->uart_.enableTXD()) { Bluefruit.disconnect(conn); return; }
    s->conn_ = conn;
    s->generation_++;
    s->up = true;
  }
  static void onDisconnect(uint16_t, uint8_t) { self()->up = false; }
  static void onRx(BLEClientUart& uart) {
    uint8_t buf[64];
    while (uart.available()) {
      const int n = uart.read(buf, sizeof(buf));
      if (n <= 0) break;
      self()->rx_.put(buf, (uint16_t)n);
    }
  }
  BLEClientUart uart_;
  ByteRing<1024> rx_;
  char name_[16] = { 0 };
  volatile uint16_t conn_ = BLE_CONN_HANDLE_INVALID;
  volatile uint8_t generation_ = 0;
  uint8_t seen_ = 0;
  bool told_ = false;
};

// ------------------------------------------------------------------- USB
// The same protocol over the USB serial port, for the setup page's "USB"
// button. Attached only while a program on the PC has the port open.
class UsbLink : public ds::Link {
 public:
  void send(const uint8_t* data, size_t len) override {
    if (!open_) return;
    Serial.write(data, len);
    Serial.flush();
  }
  uint16_t mtu() override { return 64; }
  template <class Changed>
  void service(ds::Device& dev, Changed changed) {
    const bool now = (bool)Serial;
    if (open_ && !now) { dev.detach(*this); open_ = false; changed(); }
    if (now && !open_) { dev.attach(*this); open_ = true; changed(); }
    uint8_t buf[64];
    while (open_) {
      uint16_t n = 0;
      while (n < sizeof(buf) && Serial.available()) buf[n++] = (uint8_t)Serial.read();
      if (!n) break;
      dev.onBytes(*this, buf, n);
    }
  }
 private:
  bool open_ = false;
};

// ------------------------------------------------------------- pack store
class QspiFlash : public ds::FlashDev {
 public:
  QspiFlash() : flash_(&transport_) {}
  bool begin() { ok_ = flash_.begin() && flash_.size() >= 2UL * 1024 * 1024; return ok_; }
  bool read(uint32_t addr, uint8_t* dst, uint32_t len) override { return ok_ && flash_.readBuffer(addr, dst, len) == len; }
  bool program(uint32_t addr, const uint8_t* src, uint32_t len) override { return ok_ && flash_.writeBuffer(addr, src, len) == len; }
  bool eraseSector(uint32_t sector) override { return ok_ && flash_.eraseSector(sector); }
 private:
  Adafruit_FlashTransport_QSPI transport_;
  Adafruit_SPIFlash flash_;
  bool ok_ = false;
};

/* The XIAO's 2 MB flash chip holds the pack (two slots of 480 kB). If the
 * chip does not answer, the pack is kept in RAM instead: everything works,
 * but the list has to be sent again after a power cycle. */
template <uint32_t RAM_BYTES>
class BoardStore {
 public:
  BoardStore() : flashStore_(chip_, 120), ramStore_(ram_[0], ram_[1], RAM_BYTES) {}
  ds::PackStore& begin() {
    usingFlash = chip_.begin() && flashStore_.begin();
    return usingFlash ? static_cast<ds::PackStore&>(flashStore_) : static_cast<ds::PackStore&>(ramStore_);
  }
  bool usingFlash = false;
 private:
  QspiFlash chip_;
  ds::FlashPackStore flashStore_;
  uint8_t ram_[2][RAM_BYTES];
  ds::RamPackStore ramStore_;
};

// ---------------------------------------------------------------- battery
// The XIAO measures its BAT pad through a divider on P0.31 that is switched
// in by pulling P0.14 low. Leave P0.14 low: Seeed warn against driving it
// high with a cell connected.
inline void batteryBegin() {
  pinMode(VBAT_ENABLE, OUTPUT);
  digitalWrite(VBAT_ENABLE, LOW);
  analogReference(AR_INTERNAL_2_4);
  analogReadResolution(12);
}

inline uint16_t batteryMillivolts() {
  uint32_t sum = 0;
  for (uint8_t i = 0; i < 8; i++) sum += (uint32_t)analogRead(PIN_VBAT);
  // 2.4 V full scale over 4096 counts, divider 1 M over 510 k.
  return (uint16_t)((sum / 8) * 2400UL / 4096UL * 1510UL / 510UL);
}

// Rough state of charge of one Li-ion cell from its voltage under light load.
inline uint8_t batteryPercent(uint16_t mv) {
  static const uint16_t v[] = { 3300, 3500, 3600, 3700, 3800, 3900, 4000, 4100, 4200 };
  static const uint8_t p[] = { 0, 8, 18, 35, 52, 68, 82, 93, 100 };
  if (mv <= v[0]) return 0;
  for (uint8_t i = 1; i < 9; i++) {
    if (mv <= v[i]) return (uint8_t)(p[i - 1] + (uint32_t)(mv - v[i - 1]) * (p[i] - p[i - 1]) / (v[i] - v[i - 1]));
  }
  return 100;
}

// ------------------------------------------------------------------ light
// An addressable strip showing one colour, faded between changes, with its
// supply switched off when dark and its total current capped.
class LightStrip {
 public:
  LightStrip(uint16_t count, int16_t dataPin, neoPixelType type, int16_t enablePin, uint16_t maxMilliamps,
             uint8_t milliampsPerChannel)
      : px_(count, dataPin, type), en_(enablePin), maxMa_(maxMilliamps), perCh_(milliampsPerChannel) {}

  void begin() {
    if (en_ >= 0) { pinMode(en_, OUTPUT); digitalWrite(en_, LOW); }
    px_.begin();
    px_.clear();
    powered_ = en_ < 0;
    if (powered_) px_.show();
  }

  void set(const ds::Light& l) {
    uint8_t t[3] = { 0, 0, 0 };
    if (l.on) {
      const uint32_t scale = (uint32_t)Adafruit_NeoPixel::gamma8(l.level) * Adafruit_NeoPixel::gamma8(l.master);
      const uint8_t c[3] = { l.r, l.g, l.b };
      uint32_t ma = 0;
      for (uint8_t i = 0; i < 3; i++) {
        t[i] = (uint8_t)((uint32_t)Adafruit_NeoPixel::gamma8(c[i]) * scale / (255UL * 255UL));
        ma += (uint32_t)t[i] * perCh_ * px_.numPixels() / 255UL;
      }
      if (ma > maxMa_) for (uint8_t i = 0; i < 3; i++) t[i] = (uint8_t)((uint32_t)t[i] * maxMa_ / ma);
    }
    if (t[0] == to_[0] && t[1] == to_[1] && t[2] == to_[2]) return;
    for (uint8_t i = 0; i < 3; i++) { from_[i] = now_[i]; to_[i] = t[i]; }
    fadeStart_ = millis();
    fading_ = true;
  }

  // Call from loop(). Returns true while a fade is running.
  bool service() {
    if (!fading_) return false;
    const uint32_t ms = millis();
    const uint32_t t = ms - fadeStart_;
    if (t < FADE_MS && ms - lastFrame_ < 25) return true;      // about 40 frames a second
    lastFrame_ = ms;
    const uint32_t k = t >= FADE_MS ? 256 : t * 256 / FADE_MS;
    for (uint8_t i = 0; i < 3; i++) now_[i] = (uint8_t)(from_[i] + ((int32_t)to_[i] - from_[i]) * (int32_t)k / 256);
    const bool dark = !now_[0] && !now_[1] && !now_[2];
    if (!dark && !powered_) { digitalWrite(en_, HIGH); powered_ = true; delay(3); }
    if (powered_) { px_.fill(Adafruit_NeoPixel::Color(now_[0], now_[1], now_[2])); px_.show(); }
    if (k >= 256) {
      fading_ = false;
      if (dark && en_ >= 0 && powered_) {          // data low before the supply goes, or the strip is fed through its data pin
        digitalWrite(en_, LOW);
        powered_ = false;
      }
    }
    return fading_;
  }

 private:
  enum { FADE_MS = 400 };
  Adafruit_NeoPixel px_;
  int16_t en_;
  uint16_t maxMa_;
  uint8_t perCh_;
  uint8_t now_[3] = { 0, 0, 0 }, from_[3] = { 0, 0, 0 }, to_[3] = { 0, 0, 0 };
  uint32_t fadeStart_ = 0, lastFrame_ = 0;
  bool fading_ = false, powered_ = false;
};

// Starts Bluetooth. `fast` asks for long packets (quicker uploads) at the cost
// of more memory for the radio stack; if the board then fails to start
// Bluetooth, build with fast = false.
inline bool bluetoothBegin(const char* name, uint8_t peripherals, uint8_t centrals, bool fast) {
  if (fast) {
    Bluefruit.configPrphConn(247, BLE_GAP_EVENT_LENGTH_DEFAULT, 2, 1);
    if (centrals) Bluefruit.configCentralConn(247, BLE_GAP_EVENT_LENGTH_DEFAULT, 1, 2);
  }
  if (!Bluefruit.begin(peripherals, centrals)) return false;
  Bluefruit.autoConnLed(false);
  Bluefruit.setTxPower(4);
  Bluefruit.setName(name);
  return true;
}

}  // namespace dsb
