# Link protocol and pack format, version 1

The setup page talks to a device, and the selector talks to the sign, with the same framed request and reply protocol. It runs over three carriers:

- **Bluetooth LE:** the Nordic UART service. The device is the peripheral.
- **USB:** the board's serial port at any baud rate, with DTR set.
- **Relay:** a tunnel to the sign through a connected selector (see below).

Two implementations exist and are tested against each other: `webapp/js/protocol.js` with `webapp/js/simdevice.js`, and `firmware/libraries/DoorSignCore`.

All integers are little-endian.

## Bluetooth

| Item | Value |
|---|---|
| Service | `6E400001-B5A3-F393-E0A9-E50E24DCCA9E` |
| Write to the device (write, write without response) | `6E400002-…` |
| Notifications from the device | `6E400003-…` |
| Sign's name | `DoorSign` |
| Selector's name | `DoorSel` |

The link is a byte stream. A frame may be split across several writes or notifications, and one write may carry more than one frame.

## Frame

```
D5 5A | LEN u16 | TYPE u8 | SEQ u8 | PAYLOAD … | CRC u16
```

- `LEN` counts `TYPE`, `SEQ` and the payload, so it is the payload length plus 2.
- `CRC` is CRC-16/CCITT-FALSE (polynomial 0x1021, initial value 0xFFFF, no reflection) over `LEN` to the end of the payload.
- A device accepts payloads up to the `maxPayload` it reports in `INFO` (240 in this firmware). The setup page accepts up to 1024.
- A receiver that sees a bad length or checksum skips one byte and looks for `D5 5A` again.

`SEQ` pairs a reply with its request. `SEQ` 0, or any type from 0xC0 up, marks an unsolicited event. Requesters use these ranges so that two of them can share the sign:

| Requester | SEQ |
|---|---|
| Setup page, direct link | 1 to 255 |
| Selector's own requests to the sign | 1 to 127 |
| Setup page through the selector's tunnel | 128 to 254 |

Requests are stop-and-wait: one outstanding request per requester. A request that gets no reply is repeated with the same `SEQ`.

## Requests

| Type | Name | Payload | Reply |
|---|---|---|---|
| 0x01 | HELLO | none | INFO |
| 0x02 | GET_STATE | none | STATE |
| 0x03 | SET_STATUS | index u8 | ACK. The sign shows the status. The selector shows it and sends it to the sign. |
| 0x04 | PACK_BEGIN | size u32, CRC-32 u32, config id u32 | ACK |
| 0x05 | PACK_DATA | offset u32, data | ACK with the next offset expected, u32 |
| 0x06 | PACK_END | none | ACK once the pack is checked and stored |
| 0x07 | PREVIEW_LIGHT | r, g, b, level, seconds u16 | ACK. Shows that colour for the time given; 0 seconds cancels. |
| 0x08 | IDENTIFY | none | ACK. The light shows white for 1.5 s. |
| 0x09 | PACK_READ | offset u32, length u16 | PACK_CHUNK: offset u32, data |
| 0x0A | RELAY_OPEN | none | ACK (selector only) |
| 0x0B | RELAY_DATA | bytes for the sign | ACK |
| 0x0C | RELAY_CLOSE | none | ACK |

## Replies and events

| Type | Name | Payload |
|---|---|---|
| 0x80 | ACK | request type u8, then any extra bytes |
| 0x81 | INFO | 36 bytes, below |
| 0x82 | STATE | 16 bytes, below |
| 0x89 | PACK_CHUNK | offset u32, data |
| 0x8F | NAK | request type u8, reason u8 |
| 0xC2 | EVT_STATE | the STATE bytes, sent to every link whenever the state changes |
| 0xCB | EVT_RELAY | bytes the sign sent, passed up an open tunnel |
| 0xCC | EVT_RELAY_CLOSED | none: the selector closed the tunnel |

NAK reasons: 1 unknown request, 2 bad argument, 3 no pack stored, 4 pack too large, 5 data out of order, 6 checksum mismatch, 7 storage error, 8 busy, 9 pack not valid for this device, 10 selector not connected to the sign.

### INFO, 36 bytes

| Offset | Field |
|---|---|
| 0 | protocol version (1) |
| 1 | kind: 1 sign, 2 selector |
| 2, 3 | firmware major, minor |
| 4 | u16 largest payload the device accepts |
| 6 | u16 bytes per radio packet on this link (the page sizes its Bluetooth writes from this) |
| 8, 10 | u16 screen width, height in pixels |
| 12 | most statuses a pack may hold (16) |
| 16 | u32 largest pack the device can store |
| 20 | name, 16 bytes, NUL padded |

### STATE, 16 bytes

| Offset | Field |
|---|---|
| 0 | 1 if a valid pack is stored |
| 1 | status count |
| 2 | status shown (0xFF none). On the selector: where the knob points. |
| 3 | 1 if the light is on |
| 4 | u32 config id of the stored pack |
| 8 | u16 battery millivolts |
| 10 | battery percent |
| 11 | sign: number of links connected. Selector: 1 if connected to the sign. |
| 12 | selector: 1 same list as the sign, 0 different, 0xFF not known yet |
| 13 | selector: footer shown (0 none, 1 on the door, 2 sending, 3 no link, 4 out of sync). Sign: bit 0 external power, bit 1 charging. |

## Uploading a pack

1. `PACK_BEGIN` with the pack's size and CRC-32 (IEEE 802.3). The device prepares space; with flash storage this erases sectors, so allow 30 s.
2. `PACK_DATA` pieces in order. Each ACK carries the next offset the device expects. A piece at any other offset is ignored and the ACK repeats the expected offset, so a repeated or lost piece is harmless.
3. `PACK_END`. The device checks the CRC-32 over what it stored, checks the structure, and that the pack is for its kind and screen size. Only then does the new pack replace the old one. On any failure it replies NAK and keeps the old pack.

After a successful upload the sign keeps showing the same status index if it still exists, otherwise the power-up status. The selector does the same and sends its choice to the sign.

## The selector and the sign

The selector connects to the sign as a Bluetooth central and stays connected.

- **Knob turn:** the selector shows the next status with the "sending" footer and waits `sendDelayMs`. A further turn restarts the wait. A press sends at once.
- **Send:** `GET_STATE`. If the sign has no pack or a different config id, the footer becomes "out of sync" and nothing is sent. Otherwise `SET_STATUS`; on ACK the footer becomes "on the door".
- **No answer:** each request is tried three times, 3 s apart, then the footer becomes "no link".
- **Link up:** if the footer was "no link", the choice is sent again. Otherwise the selector asks for the sign's state and follows it.
- **Sign changed elsewhere:** the sign's `EVT_STATE` makes the selector show the same status, unless a choice of its own is waiting to be sent.

## Relay

The setup page reaches the sign through a selector, so one Bluetooth connection sets up both devices.

- `RELAY_OPEN` opens the tunnel. It is refused with NAK 10 if the selector is not connected to the sign, and NAK 8 while the selector is sending or another link holds the tunnel.
- `RELAY_DATA` carries raw bytes (whole or part frames) to the sign. Everything the sign sends comes back as `EVT_RELAY`.
- The selector closes the tunnel itself, with `EVT_RELAY_CLOSED`, when the knob is used. The page's next write opens it again.
- The page closes an idle tunnel after 2.5 s.

## Pack format, "DSPK" version 1

One blob per device. The page renders every status to a 1-bit image, so the device needs no fonts.

### Header, 40 bytes

| Offset | Field |
|---|---|
| 0 | `DSPK` |
| 4 | version (1) |
| 5 | kind: 1 sign, 2 selector |
| 6 | status count, 1 to 16 |
| 7 | power-up status index |
| 8 | u32 config id: the same in the sign's and the selector's pack for one list |
| 12, 14 | u16 image width, height (sign 800 x 480, selector 240 x 240) |
| 16 | master brightness, 0 to 255 |
| 17 | flags (0) |
| 18 | u16 selector: pause before sending, ms |
| 20 | u16 selector: seconds its light stays on after a change |
| 22 | u16 selector: seconds its screen stays on |
| 24 | sprite count |
| 25 | entry size (32) |
| 26 | u16 header size (40) |
| 28 | u32 sprite table offset |
| 32, 36 | u32 source offset, length |

### Status entry, 32 bytes each, after the header

| Offset | Field |
|---|---|
| 0 | r, g, b light colour, sRGB |
| 3 | level, 0 to 255 |
| 4 | flags: bit 0 light on for this status |
| 8, 12 | u32 image offset, encoded length |
| 16 | short name, 16 bytes, NUL padded |

### Sprite entry, 16 bytes each

| Offset | Field |
|---|---|
| 0 | id: 1 on the door, 2 sending, 3 no link, 4 out of sync (selector footers); 16 low battery (sign badge) |
| 2, 4 | u16 width, height |
| 6 | u16 y of the top edge. Sprites are drawn centred left to right. |
| 8, 12 | u32 offset, encoded length |

The sign draws sprite 16 over the status image when its battery is at or below 15%.

### Source

The editable list as JSON, at the end. Devices ignore it. The page reads it back to load a device's list into the editor.

### Image coding

Rows top to bottom, each `ceil(width / 8)` bytes, most significant bit leftmost, 1 = ink.

An encoded image is one method byte and a body:

- **0:** the rows as they are.
- **1:** each row XORed with the row above (the first row as it is), then PackBits. A control byte `n` below 128 copies the next `n + 1` bytes; above 128 it repeats the next byte `257 − n` times; 128 is not used.

## Storage in the device

The XIAO's 2 MB flash chip is used raw, in 4096-byte sectors:

| Sectors | Use |
|---|---|
| 0, 1 | records, written alternately |
| 2 to 121 | slot 0 (480 kB) |
| 122 to 241 | slot 1 (480 kB) |

A record is 24 bytes: `DSST`, sequence u32, slot u8, 3 zero bytes, pack size u32, pack CRC-32 u32, CRC-32 of the first 20 bytes.

A new pack is written to the slot not in use. Its record is written only after the pack has been read back and checked. At power-up the newest valid record whose pack passes its CRC wins, so losing power at any point leaves the old or the new pack.
