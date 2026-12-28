# Prototype firmware

Arduino firmware for the two prototype devices, both on a Seeed XIAO nRF52840.

**Not yet compiled for the board or run on hardware.** What has and has not been checked:

| Part | What it is | Checked how |
|---|---|---|
| `libraries/DoorSignCore` | All the behaviour: protocol, storage, the sign's and selector's logic, knob decoding. Portable C++11, no Arduino code | Compiled on a PC with warnings as errors and run under address and undefined-behaviour checkers against the web app's simulator: 1633 checks pass, and 726 simulator frames match byte for byte |
| `libraries/DoorSignBoard` | Bluetooth, USB, flash, battery reading, light strip | Type-checked on a PC against stub declarations I wrote from the library headers. Never built with the Arduino toolchain |
| `sign/sign.ino`, `selector/selector.ino` | Pin assignments and the glue between the two libraries and the display drivers | The same stub check only |

So expect the first real build to need fixes in `DoorSignBoard.h` and the two sketches: a wrong call signature, a missing include, a setting the Bluetooth stack rejects. The logic underneath them should not need to change. I could not install the Arduino toolchain in the environment this was written in, so the first compile is yours.

The link protocol and the pack format are in [`PROTOCOL.md`](PROTOCOL.md). Wiring, assembly and the bring-up order are in [`../prototype/PROTOTYPE.md`](../prototype/PROTOTYPE.md).

## Building

1. **Arduino IDE 2.** In Preferences, set the sketchbook location to this `firmware/` folder, so the IDE finds `libraries/DoorSignCore` and `libraries/DoorSignBoard`. (Or copy those two folders into your existing sketchbook's `libraries/`.)
2. **Board package.** Add `https://files.seeedstudio.com/arduino/package_seeeduino_boards_index.json` to the additional board manager URLs and install "Seeed nRF52 Boards". Select "Seeed XIAO nRF52840". Do not use the "mbed-enabled" package: the code uses the Bluefruit library, which only the non-mbed package has.
3. **Libraries, from the Library Manager:** GxEPD2, Adafruit GFX Library, Adafruit GC9A01A, Adafruit NeoPixel, Adafruit SPIFlash, SdFat - Adafruit Fork, Adafruit BusIO.
4. Open `sign/sign.ino` or `selector/selector.ino`, check the pin and build settings at the top, and upload over the XIAO's own USB-C socket. If the port does not appear, double-tap the XIAO's reset button to enter its bootloader.

## Settings at the top of each sketch

| Setting | Sign | Selector | Meaning |
|---|---|---|---|
| `SIGN_NAME` | `DoorSign` | `DoorSign` | Bluetooth name of the sign. The selector connects to exactly this name |
| `SELECTOR_NAME` | | `DoorSel` | Bluetooth name of the selector |
| `LED_COUNT` | 131 | 22 | Count the LEDs on the strip as fitted |
| `LED_MA_PER_CHANNEL` | 5 | 12 | From the strip's datasheet. The firmware uses it to estimate current |
| `LED_MAX_MA` | 700 | 250 | The light is dimmed to stay under this total. Lower it for bench work from a USB port |
| `BLE_FAST` | 0 | 0 | 1 asks for long Bluetooth packets, which makes uploads several times quicker. Whether the radio stack has the memory for it on this board is unknown: if Bluetooth then fails to start, set it back to 0 |
| `RAM_PACK_BYTES` | 49152 | 32768 | Room for the list in memory if the flash chip cannot be used. A list held this way is lost at power-off |
| `KNOB_REVERSE` | | 0 | 1 if turning clockwise steps backwards |
| `KNOB_EDGES_PER_DETENT` | | 2 | Sensor edges per click. 2 matches 24 alternating magnets and 24 detents |
| `LCD_ROTATION` | | 0 | 0 to 3: which way up the round display sits |

Pin assignments are in `PROTOTYPE.md` and at the top of each sketch.

## What to expect at first power-up

- **Sign:** with no list stored, the display shows a test pattern and the device advertises as `DoorSign`. If Bluetooth fails to start, the XIAO's red LED blinks 20 times and the device carries on with USB only.
- **Selector:** with no list stored, the round display reads "No list yet. Open the setup page and Send." and the device advertises as `DoorSel`. It looks for `DoorSign` and connects when it finds it.
- **Either:** connect from the setup page over USB or Bluetooth and send a list. The list is stored in the XIAO's 2 MB flash chip and survives power-off.

## Tests

```sh
sh test/run.sh              # builds DoorSignCore for the PC and checks it against the web app's simulator
sh test/check-sketches.sh   # type-checks the sketches and DoorSignBoard against the stubs
```

`run.sh` needs g++ or clang++ and Node. It regenerates `test/vectors.txt` from the web app's own code in `../webapp/js`, so it also catches the two sides drifting apart. Rerun it after any change to the protocol, the pack format or `DoorSignCore`.

## Known gaps

- **Power saving is not done.** The firmware keeps Bluetooth advertising and relies on the board's idle sleep. No sleep current has been measured, so the battery-life figures in the mechanical spec are still estimates.
- **Selector touch.** The touch controller's interrupt polarity is not documented. The sketch assumes active low with a pull-up. If a tap on the glass does nothing, that is the first place to look.
- **Round Display pixel writes.** The calls used to push the image to the round display were checked only against my reading of the library header.
- **Bluetooth memory.** The sign runs one peripheral link per connected device (selector and setup page). Whether the default radio-stack memory allows two links plus long packets is untested.
- **No firmware update over Bluetooth.** Updates go over the XIAO's USB socket, which means opening the housing.
