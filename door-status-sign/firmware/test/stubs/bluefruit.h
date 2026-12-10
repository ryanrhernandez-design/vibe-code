#pragma once
#include <Arduino.h>
#define BLE_CONN_HANDLE_INVALID 0xFFFF
#define BLE_GAP_ADV_FLAGS_LE_ONLY_GENERAL_DISC_MODE 0x06
#define BLE_GAP_AD_TYPE_SHORT_LOCAL_NAME 0x08
#define BLE_GAP_AD_TYPE_COMPLETE_LOCAL_NAME 0x09
#define BLE_GAP_EVENT_LENGTH_DEFAULT 3
enum { CHR_PROPS_READ = 2, CHR_PROPS_WRITE_WO_RESP = 4, CHR_PROPS_WRITE = 8, CHR_PROPS_NOTIFY = 16 };
enum SecureMode_t { SECMODE_NO_ACCESS = 0x00, SECMODE_OPEN = 0x11 };
typedef uint32_t err_t;
struct ble_gap_evt_adv_report_t { int unused; };
typedef void (*ble_connect_callback_t)(uint16_t conn_hdl);
typedef void (*ble_disconnect_callback_t)(uint16_t conn_hdl, uint8_t reason);
extern const uint8_t BLEUART_UUID_SERVICE[];
extern const uint8_t BLEUART_UUID_CHR_RXD[];
extern const uint8_t BLEUART_UUID_CHR_TXD[];

class BLEUuid {
 public:
  BLEUuid(void);
  BLEUuid(uint16_t uuid16);
  BLEUuid(uint8_t const uuid128[16]);
};
class BLEService {
 public:
  BLEService(void);
  BLEService(BLEUuid bleuuid);
  virtual err_t begin(void);
};
class BLECharacteristic {
 public:
  typedef void (*write_cb_t)(uint16_t conn_hdl, BLECharacteristic* chr, uint8_t* data, uint16_t len);
  BLECharacteristic(void);
  BLECharacteristic(BLEUuid bleuuid);
  void setProperties(uint8_t prop);
  void setPermission(SecureMode_t read_perm, SecureMode_t write_perm);
  void setMaxLen(uint16_t max_len);
  void setWriteCallback(write_cb_t fp, bool useAdaCallback = true);
  virtual err_t begin(void);
  bool notifyEnabled(void);
  bool notifyEnabled(uint16_t conn_hdl);
  bool notify(const void* data, uint16_t len);
  bool notify(uint16_t conn_hdl, const void* data, uint16_t len);
};
class BLEConnection {
 public:
  uint16_t getMtu(void);
};
class BLEClientService {
 public:
  virtual bool begin(void);
  virtual bool discover(uint16_t conn_handle);
};
class BLEClientUart : public BLEClientService {
 public:
  typedef void (*rx_callback_t)(BLEClientUart& svc);
  BLEClientUart(uint16_t fifo_depth = 256);
  virtual bool begin(void);
  virtual bool discover(uint16_t conn_handle);
  void setRxCallback(rx_callback_t fp);
  bool enableTXD(void);
  virtual int read(void);
  virtual int read(uint8_t* buf, size_t size);
  virtual size_t write(uint8_t b);
  virtual size_t write(const uint8_t* content, size_t len);
  virtual int available(void);
};
class BLEScanner {
 public:
  typedef void (*rx_callback_t)(ble_gap_evt_adv_report_t*);
  void useActiveScan(bool enable);
  void setInterval(uint16_t interval, uint16_t window);
  void restartOnDisconnect(bool enable);
  bool start(uint16_t timeout = 0);
  bool resume(void);
  void setRxCallback(rx_callback_t fp);
  uint8_t parseReportByType(const uint8_t* scandata, uint8_t scanlen, uint8_t type, uint8_t* buf, uint8_t bufsize = 0);
  uint8_t parseReportByType(const ble_gap_evt_adv_report_t* report, uint8_t type, uint8_t* buf, uint8_t bufsize = 0);
  bool checkReportForService(const ble_gap_evt_adv_report_t* report, BLEClientService& svc);
  bool checkReportForService(const ble_gap_evt_adv_report_t* report, BLEService& svc);
};
class BLEAdvertisingData {
 public:
  bool addFlags(uint8_t flags);
  bool addTxPower(void);
  bool addName(void);
  bool addService(BLEService& service);
};
class BLEAdvertising : public BLEAdvertisingData {
 public:
  void setFastTimeout(uint16_t sec);
  void setInterval(uint16_t fast, uint16_t slow);
  void restartOnDisconnect(bool enable);
  bool start(uint16_t timeout = 0);
};
class BLEPeriph {
 public:
  uint8_t connected(void);
  void setConnectCallback(ble_connect_callback_t fp);
  void setDisconnectCallback(ble_disconnect_callback_t fp);
};
class BLECentral {
 public:
  bool connect(const ble_gap_evt_adv_report_t* adv_report);
  void setConnectCallback(ble_connect_callback_t fp);
  void setDisconnectCallback(ble_disconnect_callback_t fp);
};
class AdafruitBluefruit {
 public:
  void configPrphConn(uint16_t mtu_max, uint16_t event_len, uint8_t hvn_qsize, uint8_t wrcmd_qsize);
  void configCentralConn(uint16_t mtu_max, uint16_t event_len, uint8_t hvn_qsize, uint8_t wrcmd_qsize);
  bool begin(uint8_t prph_count = 1, uint8_t central_count = 0);
  void setName(const char* str);
  bool setTxPower(int8_t power);
  void autoConnLed(bool enabled);
  bool disconnect(uint16_t conn_hdl);
  BLEConnection* Connection(uint16_t conn_hdl);
  BLEPeriph Periph;
  BLECentral Central;
  BLEScanner Scanner;
  BLEAdvertising Advertising;
  BLEAdvertisingData ScanResponse;
};
extern AdafruitBluefruit Bluefruit;
