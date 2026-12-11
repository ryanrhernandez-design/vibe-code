// Sizes and constants shared by both devices and the web app.
#pragma once
#include <stddef.h>
#include <stdint.h>

#ifndef DS_MAX_PAYLOAD
#define DS_MAX_PAYLOAD 240            // largest frame payload a device accepts
#endif
#define DS_FRAME_MAX (DS_MAX_PAYLOAD + 8)
#ifndef DS_MAX_LINKS
#define DS_MAX_LINKS 4                // app over Bluetooth, app over USB, selector, spare
#endif
#define DS_MAX_STATUSES 16
#define DS_PROTO_VERSION 1
#define DS_FW_MAJOR 0
#define DS_FW_MINOR 1
#define DS_LOW_BATT_PCT 15            // the sign draws its low-battery badge at or below this
#ifndef DS_SPRITE_BYTES
#define DS_SPRITE_BYTES 2048          // largest decoded sprite (footer or badge)
#endif

namespace ds {

enum Kind : uint8_t { KIND_SIGN = 1, KIND_SELECTOR = 2 };

enum Type : uint8_t {
  T_HELLO = 0x01, T_GET_STATE = 0x02, T_SET_STATUS = 0x03, T_PACK_BEGIN = 0x04,
  T_PACK_DATA = 0x05, T_PACK_END = 0x06, T_PREVIEW_LIGHT = 0x07, T_IDENTIFY = 0x08,
  T_PACK_READ = 0x09, T_RELAY_OPEN = 0x0A, T_RELAY_DATA = 0x0B, T_RELAY_CLOSE = 0x0C,
  T_ACK = 0x80, T_INFO = 0x81, T_STATE = 0x82, T_PACK_CHUNK = 0x89, T_NAK = 0x8F,
  T_EVT_STATE = 0xC2, T_EVT_RELAY = 0xCB, T_EVT_RELAY_CLOSED = 0xCC,
};

enum Nak : uint8_t {
  NAK_UNKNOWN = 1, NAK_BAD_ARG = 2, NAK_NO_PACK = 3, NAK_TOO_BIG = 4, NAK_BAD_OFFSET = 5,
  NAK_CRC = 6, NAK_STORAGE = 7, NAK_BUSY = 8, NAK_BAD_PACK = 9, NAK_NO_SIGN = 10,
};

enum Footer : uint8_t { FOOTER_NONE = 0, FOOTER_ON_DOOR = 1, FOOTER_SENDING = 2, FOOTER_NO_LINK = 3, FOOTER_OUT_OF_SYNC = 4 };

enum Sprite : uint8_t { SPRITE_ON_DOOR = 1, SPRITE_SENDING = 2, SPRITE_NO_LINK = 3, SPRITE_OUT_OF_SYNC = 4, SPRITE_LOW_BATT = 16 };

}  // namespace ds
