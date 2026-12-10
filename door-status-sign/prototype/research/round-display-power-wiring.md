<!-- Research notes gathered by an automated web search on 10 Dec 2026. Prices and stock are as seen that day; items marked UNCONFIRMED were not verified on a vendor page. -->

# Seeed Round Display v1.1: power wiring, read from the schematic

Source: `SeeedStudio_Round_Display_for_XIAO_v1.1_SCH_230407.pdf`, rendered at 300 dpi and read section by section. Nothing here was bench-tested. The sourcing report sent earlier stands unchanged.

**1. Battery path**
- Battery connector J1 pin 1 is net `VBAT`, pin 2 is GND. `VBAT` goes straight to the charger U2 `BAT` pin (C5 4.7 µF); there is no switch between battery and charger.
- `VBAT` reaches `VSYS` through P-MOSFET Q6 (CJ2101). Q6's gate is on `USB_5V` with R3 100K to GND, so Q6 conducts when USB is absent. `USB_5V` also feeds `VSYS` through Schottky D2 (B5819WS). The sheet notes "VSYS: 3.6V~4.5V".
- Slide switch SW1 (DHT-1200S) does not switch battery current. In ON it connects `VSYS` to net `PWR_EN`; in OFF, `PWR_EN` is held low by R1 470K.
- `PWR_EN` enables the buck U1 (ETA3410, EN pin 5), which makes `SYS_3V3` from `VSYS` (R8 100K / R34 22K, noted "3.32V").
- `PWR_EN` also turns on Q2 (CJ3134KW, via R5 5.1K), which pulls the gate of Q3 (CJ2101) low through R9 0R. Q3 then joins `SYS_3V3` to `XIAO_3V3`.
- So the battery feeds the XIAO through its **3V3 header pin** (`XIAO_3V3`, J4 pin 3), and only with SW1 ON. Nothing on the board drives `USB_5V`, and nothing goes to the XIAO BAT pads.

**2. What powers the LCD, backlight and touch chip**
- All three run from `LCD_3V3`, which is `SYS_3V3` through ferrite FB2 (120R/2A). That is the board's own ETA3410 rail. LEDA and VDD (J9 pins 3 and 4) and TP-VCC (pin 10) are all `LCD_3V3`.
- No battery, XIAO on USB, SW1 ON: `USB_5V` → D2 → `VSYS` → U1 → `SYS_3V3`. The display is powered, and Q3 also ties `SYS_3V3` to `XIAO_3V3`.
- No battery, XIAO on USB, SW1 OFF: U1 is disabled and Q3 is off (gate pulled to `XIAO_3V3` by R13 470K). As drawn, Q3's body diode points from `SYS_3V3` to `XIAO_3V3`, so the XIAO cannot back-feed the display rail. **The display is unpowered with the switch OFF.** The diode direction is read from the symbol; treat it as probable until tested.

**3. Charger**
- U2 is an ETA4054S2F. VIN (pin 4) is `USB_5V`, which is the XIAO 5V header pin (J4 pin 1).
- No enable pin is drawn (pins are VIN, ISEN, VSS, /CHG, BAT), so it is active whenever `USB_5V` is present, whatever SW1's position.
- ISEN has R2 2.4K to GND, noted "Rset=2.4K 400mA". /CHG drives red LED D1 through R6 2K from `USB_5V`.

**4. Backlight**
- LEDK (J9 pin 2) goes through R17 10R to N-MOSFET Q1 (CJ3134KW), source to GND. The sheet notes "Iledk=40mA".
- Q1's gate is net `BG_LIGHT` through R19 1K. D6 reaches `BG_LIGHT` through SW2 position 2. It is **active-high**; the Seeed library drives D6 HIGH to turn it on.
- R18 100K pulls the gate up to `LCD_3V3`. R33 (gate to GND) is marked DNP. So with KE position 2 OFF, the **backlight is ON by default** whenever `LCD_3V3` is up, and cannot be dimmed or switched.

**5. KE position 1 (battery sense)**
- A0/D0 connects through SW2 position 1 to net `BAT_READ`.
- `BAT_READ` is the midpoint of R28 470K 1% (top) and R29 470K 1% (to GND), a 1:2 divider. The sheet notes "A0/BAT: 1800mV~2150mV" for "VBAT: 3.6~4.3V".
- The top of the divider reaches `VBAT` through Q4 (CJ2101), which is switched by Q5 (CJ3134KW) from `PWR_EN` (R20 4.7K, R26 470K, R7 470K). The divider is connected only when SW1 is ON.
- With position 1 OFF, nothing else on the board touches D0.

**6. LCD reset**
- `LCD_RST` is a fixed RC: R27 10K to `LCD_3V3` and C19 100 nF to GND.
- It drives both RST (J9 pin 9) and TP_RST (pin 12). It is not connected to any XIAO pin or to the XIAO reset.

**7. Touch interrupt**
- D7 goes through R32 0R to TP_INT (J9 pin 13). **No pull-up is drawn on the board.**
- The Seeed library sets `pinMode(TOUCH_INT, INPUT_PULLUP)` and treats LOW as touched, so it is used as active-low. The schematic itself does not state polarity, and whether the module has its own pull-up is UNCONFIRMED.

**8. D2 and D9**
- D2 (`D2/SD_CS`): R12 4.7K pull-up to `VDD_3V3_SD` (which is `SYS_3V3` through FB1), ESD diode D6 to GND, and a direct connection to the card CS pin. Nothing else.
- D9 (`D9/MISO`): R10 4.7K pull-up to `VDD_3V3_SD`, R14 33R to the card DO pin, ESD diode D8 to GND. Nothing else; the LCD does not use MISO.
- Both idle high through 4.7K to the 3.3 V rail, so about 0.7 mA flows whenever either is held low. That matters if you put a micropower open-drain Hall output on them.
- D4/D5 also carry R30/R31 4.7K pull-ups to `SYS_3V3` (shared by touch and the PCF8563 RTC).

**Header contents**
- The Round Display schematic labels the two 1x7 headers as: J5 = A0/D0, A1/D1, A2/D2, A3/D3, D4/SDA, D5/SCL, D6/TX; J4 = 5V, GND, 3V3, D10/MOSI, D9/MISO, D8/SCK, D7/RX. Only D0–D10, 5V, GND and 3V3.
- I did not fetch a XIAO nRF52840 pinout, so its underside pads (BAT, NFC, SWD, reset) are UNCONFIRMED.

**UNCONFIRMED**
- Q3 and Q6 body-diode directions (read from symbol orientation only).
- SW1 OFF contact detail (either way `PWR_EN` ends up low through R1).
- TP_INT polarity and pull-up on the module side.
- All behaviour above is inferred from the drawing, not measured.
