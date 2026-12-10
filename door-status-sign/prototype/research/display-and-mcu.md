<!-- Research notes gathered by an automated web search on 10 Dec 2026. Prices and stock are as seen that day; items marked UNCONFIRMED were not verified on a vendor page. -->

# Sourcing report: 7.5" e-paper wall sign prototype (checked 10 Dec 2026)

Nothing was bought and no forms were submitted. Prices are as shown on the page on the day. Amazon and Mouser blocked automated access, so they are unconfirmed. Three figures are my own derivations and are labelled as such: the EN04/EN05 board outlines, the EN05 pin map, and the Seeed driver board size estimate.

## 1. Raw panel

| Source | Product / SKU | Price (USD) | Stock seen | Bare or kit | Outline and FPC stated |
|---|---|---|---|---|---|
| Good Display shop (buyepaper.com redirects to buy-lcd.com) | "7.5inch E-Ink Screen Module 4-Grayscale 800x480 … GDEY075T7", SKU GDEY075T7 | $29.69 shown (list $34.92, "15% OFF"). Variant list prices: bare 34.92; with DESPI-C02 41.42; with DESPI-L(C02) 59.42; with ESP32-L(C02) 50.42 | Page metadata says "in stock"; page data shows qty 73 bare, 23 with C02. Visible counter reads "0 in stock" until a variant is picked, so the live count is UNCONFIRMED | Bare, or bundles | Page: 170.2 x 111.2 x 1.25 mm, "24 pin, 0.5 mm", UC8179. FPC position not on page |
| GDEY075T7 datasheet (2021 copy hosted by LaskaKit) | — | — | — | — | 170.20±0.2 x 111.20±0.2 x 1.25±0.1. Tail leaves a 170.2 mm edge, 24.00±0.30 long, 12.50±0.1 wide, tail edge 79.90±0.30 from one short edge. Stiffener 6.00±0.50, 0.30±0.03 thick at contacts. VCI 2.5–3.6 V, deep sleep 2 µA typ / 5 max |
| Waveshare | "7.5inch e-Paper", SKU 13187 | $47.99 headline; qty table 1–9 $46.39, 10–49 $45.59 | "Add to Cart" active, no count | Bare ("without PCB") | Page: 170.20 × 111.20 × 0.98 mm in specs, but 1.18 in its selection guide. FPC not on page |
| Waveshare | "7.5inch e-Paper HAT", SKU 13504 | $56.99 headline; 1–9 $54.59 | "Add to Cart" active, no count | Kit: panel, e-Paper Driver HAT, 2 screws, GH1.25 9-pin cable ~20 cm | 170.2 × 111.2 mm; driver board 65.0 × 30.2 |
| Waveshare V2 spec PDF | — | — | — | — | 170.2±0.2 × 111.2±0.2 × 1.18±0.1. Tail 24±0.2 long, edges at 77.8±0.2 and 90.3±0.2 from one short edge. Stiffener 6±0.3. Drawing note "GD7965" |
| PiShop.us | "800×480, 7.5inch E-Ink display HAT for Raspberry Pi", SKU 1772 | $60.95 | Out of stock | Kit | 170.2 × 111.2 mm. No raw-panel listing found |
| The Pi Hut | No plain B/W Waveshare 7.5" raw panel or HAT found. Nearest: WAV-21393 laminated-glass B/W raw panel; ADA6396 | £52.80; £57.40 (GBP) | "Only 7 units left"; "Only 6 units left" | Bare | WAV-21393 is 177.2 × 118.2 × 2.00 mm, a different outline |
| DigiKey | Waveshare: search "did not return any results". Seeed 104990861 (1597-104990861-ND). Adafruit 6396 (1528-6396-ND) | $35.00; $59.95 | 1 in stock; 0 (1 expected 21-Dec-2026) | Bare | — |
| Seeed | "7.5" Monochrome eInk / ePaper Display with 800x480 Pixels…", SKU 104990861 | $35.00 (CN, DE warehouses); $36.99 (US warehouse) | InStock in all three | Bare | Page: 170.2 x 111.2 x 1.25, UC8179, "24 Pin FPC, 0.5mm Pitch". Datasheet (SEEKINK T075A04): 1.10±0.15 thick, tail 24.00±0.3 long, 12.50 wide, 79.90±0.3 from edge, stiffener 4.50±0.3 |
| Adafruit | "7.5" 800x480 Monochrome eInk / ePaper - Bare Display - UC8179 Chipset", ID 6396 | $59.95 | 50 in stock | Bare | Outline not on page |
| Amazon | ASINs B075R69T93 (raw) and B075R4QY3L (HAT) appear in search | UNCONFIRMED | UNCONFIRMED | — | — |
| Mouser | — | UNCONFIRMED | UNCONFIRMED | — | — |

**Same outline?** Yes. The Waveshare V2 drawing gives 170.2 × 111.2 mm, the same as GDEY075T7. The tail is the same length (24 mm) and in the same place: 170.2 − 79.9 = 90.3, matching Waveshare's 77.8/90.3. That puts the tail centre about 1.05 mm off the panel centreline. The differences are thickness (1.18 vs 1.25 mm) and the controller note (GD7965), which means a different GxEPD2 class. Seeed's panel also matches on outline and tail position, but is 1.1 mm thick with a shorter stiffener.

## 2. Driver / adapter boards

| Board | Price | Stock | Outline (mm) | Height | Signals | XIAO socket | FFC extension |
|---|---|---|---|---|---|---|---|
| Good Display DESPI-C02 | $8.50 (list $9.99) | Metadata "in stock"; stock field 99; live count UNCONFIRMED | 41 × 22 | Not stated. Photos show a flat board with an 8-pin right-angle header fitted, overhanging one short edge | BUSY, RES, D/C, CS, SCK, SDI, GND, 3.3V. 3.3 V only. RESE switch 2.2 Ω / 0.47 Ω | No | None |
| Waveshare e-Paper Driver HAT, SKU 13512 | $9.99 headline; 1–9 $8.79 | "Add to Cart", no count | 65.0 × 30.2 | Not stated | VCC, GND, DIN, CLK, CS, DC, RST, BUSY, PWR on a GH1.25 9-pin (Rev2.3) and the 40-pin. 3.3/5 V level translator. Display Config "0.47R (B)" for 7.5" | No | Page says "Comes with adapter board and FFC cable" and photos show it, but the package list omits it |
| Waveshare ESP32 Driver Board, SKU 15823 | $14.99 | "Add to Cart" | 29.46 × 48.25 | Not stated | Own ESP32, 5 V supply | No | Adapter + 24PIN FFC included |
| Waveshare ESP8266 Driver Board, SKU 14138 | $13.99 | "Add to Cart" | 29.46 × 48.26 | Not stated | Own ESP8266 | No | Adapter + 24PIN FFC included |
| Waveshare e-Paper Shield 15082 / Shield (B) 26506 | $12.99 / $9.99 | "Add to Cart" / "BACKORDER", bulk only | 53.34 × 53.34 | Not stated | Arduino shield | No | Adapter + 24PIN FFC ((B): "~200mm") |
| Seeed ePaper Driver Board for XIAO, SKU 114993558 | $5.90 (CN/DE), $6.99 (US). DigiKey $5.90 | Seeed InStock. DigiKey 0 (1 expected 18-Jan-2027) | Not stated by Seeed. About 41 × 25 by my scaling of Seeed's photo; a retailer search snippet said 43 × 26 × 8. UNCONFIRMED | Not stated | RST D0, CS D1, BUSY D2, DC D3, SCK D8, MOSI D10, 3V3, GND. FPC "24 Pin 0.5mm Top Contact". ETA9740 charger ("Charging current = 0.5A" on schematic), JST 2.0, switch | Yes, 2 × 7-pin female | None. Seeed lists the 7.5" mono panel as working with XIAO nRF52840 |
| Seeed ePaper Breakout Board, SKU 105990172 | $4.90 (US $5.99) | OutOfStock | Not stated | Not stated | Same pin map | Yes | None. Page: "not compatible with the 7.5-inch Monochrome ePaper display" |
| Seeed XIAO ePaper Display Board EN05, SKU 100085486 | $9.90 (US $11.99) | InStock | 52.16 × 25.0, from Seeed's KiCad PCB V1.11 | Not stated (wiki: PCB 1.2 mm) | XIAO nRF52840 Plus is soldered on. Traced from the schematic: BUSY D3, CS D7, SCK D8, MOSI D10, RES D11, DC D16, display power enable D6. JST 2.0, slide switch, 3 keys | No (MCU integrated) | "24Pin Adapter and 24Pin FFC Extension Cable ×1" included |
| Seeed EN04, SKU 100003489 | $10.90 (US $12.99) | InStock | 41.23 × 80.0, from KiCad V1.2 | Not stated | XIAO nRF52840 Plus; 24-pin and 50-pin by jumper | No | 24-pin and 50-pin adapter + FFC included |
| Adafruit eInk Breakout Friend, ID 4224 | $8.50 | Adafruit out of stock. DigiKey 19 in stock | 34.7 × 21.5 | 3.5 | Per Adafruit's general eInk pinout guide: VIN (3–5 V), 3V3, GND, SCK, MISO, MOSI, ECS, D/C, SRCS, RST, BUSY, ENA. Level shifter, 3.3 V regulator, 32 KB SRAM. Header supplied loose | No | Not included; 4230 + 4524 suggested |

- **Waveshare 40-pin header:** product photos show a 2×20 female header fitted on the underside. The text never says "pre-soldered", and no board height is published.
- **Seeed EE04/EE05:** these are the ESP32-S3 versions of EN04/EN05, so not applicable.
- **Seeed driver board power path:** the ETA9740 feeds the XIAO through its 5V pin, and a Seeed forum user flagged that its effect on sleep current was untested.

**Recommendation: DESPI-C02.** At 41 × 22 mm it fits the 48 mm bay, it is passive 3.3 V with no regulator or level shifter to drain the battery, and it comes from the panel maker as a bundle with the panel. GxEPD2's wiring notes say: "for 3.3V processors, no level converters are needed. Use DESPI-C02 instead. Uses less power." Wire it to a XIAO laid flat beside it. Its height is unpublished, so measure on receipt and expect to remove the right-angle header.

The Seeed socket board is cheaper, but a XIAO on female headers is unlikely to clear 9 mm (not confirmed). The EN05 is the neatest single board and includes the FFC kit, but it swaps your MCU for a soldered XIAO nRF52840 Plus and is 52 mm long, so it only fits lengthwise.

## 3. 24-pin 0.5 mm FFC extension options

| Vendor / part | Price | Stock | Contact side | Length |
|---|---|---|---|---|
| Adafruit 4524 "24-pin 0.5mm FFC / FPC Extender" (adapter board only) | $0.95 | Adafruit in stock; DigiKey 1,360 | Pin 1 maps to pin 24, so it "need[s] … a cable that has contacts on the same side (type A)". For 0.3 mm thick tails | — |
| Adafruit 4230 "24-pin eInk / ePaper Extension Cable 0.5mm Pitch - 25cm Long" | $1.50 (4524 offered as add-on) | In stock | Not stated on page | 250 mm |
| Adafruit 6384 / 6385 / 6386 "A-B (D) type" cables | $0.95 / $1.25 / $0.75 | 41 in stock / out of stock / in stock | "Pin one on one side will match with pin one on the other"; contact faces not stated. Not the type 4524 asks for | 50 / 100 / 250 mm |
| Molex 0151660255 at DigiKey (WM11316-ND), cable only | $2.53 | 1,361 | "Top on Both Sides" (same side) | 101.6 mm |
| Molex 0151660259 at DigiKey (WM11333-ND), cable only | $2.70 | 740 | "Top on Both Sides" | 152.4 mm |
| Waveshare adapter + 24PIN FFC | Bundled only (Driver HAT $9.99, others above) | — | Not stated | "~200mm" on Shield (B); otherwise not stated |
| Seeed "24Pin Adapter and 24Pin FFC Extension Cable" | Bundled with EN05 ($9.90) and EN04 | — | Not stated | Not stated |

No standalone kit turned up on Waveshare's site search or Good Display's shop search, and I found none sold separately by Seeed.

## 4. Microcontroller: Seeed Studio XIAO nRF52840 (non-Sense), SKU 102010448

| Item | Finding |
|---|---|
| Seeed | $9.90 (CN, DE warehouses), $10.99 (US warehouse); InStock. Pin headers supplied loose |
| DigiKey | 1597-102010448-ND, $10.38, 1,352 in stock, 4-week lead time |
| Size | 21 × 17.8 mm; thickness not stated |
| I/O | 11 GPIO (PWM), 6 ADC, 1 UART, 1 I2C, 1 SPI, NFC, SWD |
| Charger | BQ25101 (BQ25101YFPT on schematic). About 50 mA with P0.13 high-impedance, about 100 mA with P0.13 driven low |
| Flash | P25Q16H, 2 MB, QSPI on P0.20–P0.25 |
| Underside pads | BAT+, BAT−, SWDIO, SWCLK, RST, GND, NFC1 (P0.09), NFC2 (P0.10). No USB D+/D− pads on Seeed's back pinout |
| 5V pin | Directly on the USB VBUS net, no series diode (schematic V1.2, 2026-08-28; wiki: "5V / VBUS / Power Input/Output"). It is not powered from the battery. 3.3 V comes from an SGM2040 LDO rated 250 mA |
| Sleep current | "Standby power consumption: 5μA" (product page); "less than 5μA" (wiki). One forum user measured about 9.99 µA System OFF with an e-paper attached |
| Arduino packages | "Seeed nRF52 Boards" (recommended for BLE and low power) and "Seeed nRF52 mbed-enabled Boards". Board-manager URL: https://files.seeedstudio.com/arduino/package_seeeduino_boards_index.json |
| GxEPD2 class | `GxEPD2_750_GDEY075T7` (src/gdey/GxEPD2_750_GDEY075T7.h, "Controller: UC8179", 800×480; renamed from `GxEPD2_750_YT7` in v1.5.4). Library v1.6.9. `GxEPD2_750_T7` is the GDEW075T7 / GD7965 class, for the Waveshare V2 panel |
| GxEPD2 on nRF52840 | library.properties says `architectures=*`; the example selection header has no nRF52 branch. Seeed forum users report it working on XIAO nRF52840 Sense with 4.2" and 1.54" panels. No report found for the 7.5" class on nRF52840 |

GxEPD2's README also warns: "7.5" e-paper displays don't work reliable if fed from 3.3V Arduino pin". Check the XIAO's 250 mA LDO against refresh current.

## Recommended picks

1. **Panel:** GDEY075T7 with DESPI-C02 from Good Display's shop (bundle list price $41.42). It is the exact part, the cheapest, and matches the GxEPD2 class. The fallback with US stock is Seeed 104990861 ($36.99): same outline and tail position, UC8179, but a different maker.
2. **Driver board:** DESPI-C02, for the reasons above. Use the Seeed EN05 only if changing to the nRF52840 Plus is acceptable.
3. **FFC extension, if the 24 mm tail won't reach:** Adafruit 4524 plus Molex 0151660255 (101.6 mm, same side), both in stock at DigiKey, about $3.48 together.
4. **MCU:** XIAO nRF52840 from DigiKey ($10.38, 1,352 in stock) or Seeed's US warehouse ($10.99), using the Seeed nRF52 Boards package.

## UNCONFIRMED

- Amazon and Mouser price and stock (bot-blocked).
- Live stock counts at buy-lcd.com and Waveshare.
- Waveshare's current-production controller: the spec PDF is dated 2018–2020, and the wiki says units sold after Sept 2023 need a different demo program. Thickness conflicts on its own page (0.98 vs 1.18 mm).
- A plain B/W Waveshare 7.5" raw panel at PiShop or The Pi Hut (none found).
- DESPI-C02 height, FPC contact side, and the right RESE position for GDEY075T7; its spec PDF returned 403. Waveshare states 0.47R for its own 7.5" on its HAT.
- Waveshare Driver HAT height, and whether the adapter and FFC are really in the box.
- Seeed driver board outline and height, and the ETA9740's standby drain.
- EN05/EN04 height; the EN05 pin map is my net trace from KiCad (D16 for DC needs checking against the Plus pin table); bundled FFC length and contact side.
- Eink Breakout Friend pin list (taken from Adafruit's general guide) and Adafruit 6396 outline.
- Contact faces of Adafruit's A-B (D) cables and of the 4230 cable.
- XIAO thickness.
- `GxEPD2_750_GDEY075T7` on an nRF52840 core specifically, and whether Seeed's SEEKINK panel works with that class.
- Good Display's web pages give active area 163.2 × 97.72; the datasheet says 97.92.
- TME ($51.11 for 13187) and RobotShop figures came from search snippets only.

## URLs relied on

**Panel**
- https://www.good-display.com/product/396.html
- https://buyepaper.com/products/gdey075t7 (redirects to https://buy-lcd.com/products/gdey075t7)
- https://www.laskakit.cz/user/related_files/gdey075t7.pdf
- https://www.waveshare.com/7.5inch-e-paper.htm
- https://www.waveshare.com/7.5inch-e-paper-hat.htm
- https://www.waveshare.com/wiki/7.5inch_e-Paper_HAT_Manual
- https://files.waveshare.com/upload/6/60/7.5inch_e-Paper_V2_Specification.pdf
- https://www.pishop.us/product/800-480-7-5inch-e-ink-display-hat-for-raspberry-pi/
- https://thepihut.com/products/7-5-e-paper-raw-panel-fully-laminated-800x480
- https://thepihut.com/collections/epaper-displays/products/7-5-800x480-monochrome-eink-epaper-bare-display-uc8197-chipset
- https://thepihut.com/collections/epaper-displays
- https://www.seeedstudio.com/7-5-Monochrome-ePaper-Display-with-800x480-Pixels-p-5788.html
- https://files.seeedstudio.com/wiki/Other_Display/750-epaper/7.5_inch_Monochrome_ePaper_Display_Datasheet.pdf
- https://files.seeedstudio.com/Bazaar/product_pdf/104990861.pdf
- https://www.adafruit.com/product/6396
- https://www.digikey.com/en/products/detail/adafruit-industries-llc/6396/27545862
- https://www.digikey.com/en/products/result?keywords=104990861
- https://www.digikey.com/en/products/result?keywords=waveshare%20e-paper
- Blocked: https://www.amazon.com/dp/B075R69T93, https://www.amazon.com/dp/B075R4QY3L, https://www.mouser.com/c/?q=waveshare%207.5inch%20e-Paper

**Driver boards**
- https://www.good-display.com/product/516.html
- https://buy-lcd.com/products/development-kit-connection-adapter-board-for-eaper-display-demo-kit
- https://www.good-display.com/companyfile/29.html
- https://www.waveshare.com/e-paper-driver-hat.htm
- https://www.waveshare.com/wiki/E-Paper_Driver_HAT
- https://www.waveshare.com/product/displays/e-paper/driver-boards.htm
- https://www.waveshare.com/e-paper-esp32-driver-board.htm
- https://www.waveshare.com/e-paper-esp8266-driver-board.htm
- https://www.waveshare.com/e-paper-shield.htm
- https://www.waveshare.com/e-paper-shield-b.htm
- https://www.seeedstudio.com/ePaper-breakout-Board-for-XIAO-V2-p-6374.html
- https://files.seeedstudio.com/Bazaar/product_pdf/114993558.pdf
- https://wiki.seeedstudio.com/xiao_eink_expansion_board_v2/
- https://files.seeedstudio.com/wiki/xiao_075inch_epaper_panel/ePaper_Driver_Board.pdf
- https://files.seeedstudio.com/wiki/eInk/xiao-expansion/overview.png
- https://www.digikey.com/en/products/result?keywords=114993558
- https://thepihut.com/products/epaper-driver-board-for-xiao
- https://www.robotshop.com/products/epaper-driver-board-seeed-studio-xiao
- https://www.seeedstudio.com/ePaper-Breakout-Board-p-5804.html
- https://www.seeedstudio.com/XIAO-ePaper-Display-Board-nRF52840-EN05-p-6756.html
- https://wiki.seeedstudio.com/epaper_en05/
- https://files.seeedstudio.com/wiki/Epaper/EN05/XIAO_ePaper_Display_Board_EN05_V1.11_SCH&PCB_260420.zip
- https://files.seeedstudio.com/wiki/Epaper/EN05/HardwareOverview_EN05.png
- https://www.seeedstudio.com/XIAO-ePaper-Display-Board-nRF52840-EN04-p-6589.html
- https://wiki.seeedstudio.com/epaper_EN04/
- https://files.seeedstudio.com/wiki/Epaper/EN04/202004502_XIAO_ePaper_Display_Board_EN04_V1_SCH_and_PCB.zip
- https://wiki.seeedstudio.com/xiao_epaper_display_board_overview/
- https://wiki.seeedstudio.com/epaper_work_with_arduino
- https://www.adafruit.com/product/4224
- https://learn.adafruit.com/adafruit-eink-display-breakouts/pinouts
- https://www.digikey.com/en/products/result?keywords=adafruit%204224

**FFC extension**
- https://www.adafruit.com/product/4524
- https://mm.digikey.com/Volume0/opasdata/d220001/medias/docus/425/4524_Web.pdf
- https://www.digikey.com/en/products/result?keywords=adafruit%204524
- https://www.adafruit.com/product/4230
- https://www.adafruit.com/product/6384
- https://www.adafruit.com/product/6385
- https://www.adafruit.com/product/6386
- https://www.digikey.com/en/products/result?keywords=151660255
- https://www.digikey.com/en/products/result?keywords=151660259
- https://www.waveshare.com/catalogsearch/result/?q=e-Paper+Adapter
- https://buy-lcd.com/search/?keyword=FPC+extension

**MCU and library**
- https://www.seeedstudio.com/Seeed-XIAO-BLE-nRF52840-p-5201.html
- https://wiki.seeedstudio.com/XIAO_BLE/
- https://files.seeedstudio.com/wiki/XIAO-BLE/XIAO_nRF52840_back_pinout.png
- https://files.seeedstudio.com/wiki/XIAO-BLE/Res/260828_XIAO_nRF52840.pdf
- https://www.digikey.com/en/products/detail/seeed-technology-co-ltd/102010448/16652893
- https://github.com/ZinggJM/GxEPD2
- https://raw.githubusercontent.com/ZinggJM/GxEPD2/master/README.md
- https://raw.githubusercontent.com/ZinggJM/GxEPD2/master/library.properties
- https://raw.githubusercontent.com/ZinggJM/GxEPD2/master/src/gdey/GxEPD2_750_GDEY075T7.h
- https://raw.githubusercontent.com/ZinggJM/GxEPD2/master/examples/GxEPD2_Example/GxEPD2_display_selection_new_style.h
- https://raw.githubusercontent.com/ZinggJM/GxEPD2/master/examples/GxEPD2_Example/GxEPD2_wiring_examples.h
- https://forum.seeedstudio.com/t/xiao-nrf52840-and-waveshare-4-2-inch-e-paper-display-success-solid-display-and-low-power/274294
- https://forum.seeedstudio.com/t/winner-winner-microamp-dinner-1-54-e-paper-xiao/295628

