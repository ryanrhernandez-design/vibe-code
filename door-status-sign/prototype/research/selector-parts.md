<!-- Research notes gathered by an automated web search on 10 Dec 2026. Prices and stock are as seen that day; items marked UNCONFIRMED were not verified on a vendor page. -->

# Parts sourcing report: selector knob (checked 10 Dec 2026)

Everything below was read from a fetched page or a downloaded datasheet unless marked UNCONFIRMED or "snippet" (seen only in a search-result summary, not on the live page). Nothing was bought or submitted.

Five findings change the design assumptions:
- **Touch IC:** the Seeed Round Display uses a CHSC6X (CHSC6413), not a CST816. Seeed's library addresses it at I2C 0x2E.
- **Stack height:** Seeed does not publish the thickness with or without a XIAO. The check against the 12 mm cup is still open.
- **Hall supply range:** no TO-92 latch I found runs at 1.8 V. DRV5013 and DRV5011 both start at 2.5 V, which is fine on the XIAO 3V3 rail.
- **Micropower latches:** DRV5012 and MLX92213 are leadless packages only, and the Silicon Labs low-voltage latches (Si7202, not Si7201) sample at 5 Hz. The usable SOT-23 part is ABLIC S-5724.
- **Plungers:** standard M4 x 9 ball plungers (McMaster, KIPP, TE-CO) are 4 N initial / 10 N final, about twice your target. Misumi light-load types match.

## 1. Seeed Studio Round Display for XIAO (SKU 104030087)

| Item | Value | Source |
|---|---|---|
| Seeed price / stock | $18.00; stock not shown | seeedstudio.com product page |
| DigiKey (US) | $18.00; 91 in stock | digikey.com product page |
| PCB diameter | 39 mm ("39 mm disc") | Seeed product page and product PDF |
| Cover glass diameter | 43.00 ± 0.05 mm (Seeed's spec table says "43 x 43 mm") | GJX0128A4-15HY datasheet |
| Visible / active area | 32.9 mm viewing, 32.4 mm active | same datasheet |
| LCD + touch module thickness | 3.05 mm; cover lens 0.95 mm | same datasheet |
| Total thickness without / with XIAO | UNCONFIRMED. A third-party page (Cirkit Designer) says 40 x 7.2 mm; unverified snippet | n/a |
| Back side | Two 1x7 female headers for the XIAO; JST 1.25 mm 2-pin battery connector; ON/OFF slide switch; 2-position "KE" DIP switch; CR927 RTC cell holder (PCF8563); microSD slot; screen FPC connector; three M2 standoffs labelled "M2*3.5*1.2mm"; ETA4054 charger; ETA3410 3.3 V buck | wiki photo, v1.1 schematic |
| Display SPI | SCK = D8, MOSI = D10 (MISO D9 goes to the SD card only) | v1.1 schematic |
| DC / CS | LCD_DC = D3, LCD_CS = D1 | schematic, library header |
| Backlight | D6, through KE switch position 2 | schematic, library header |
| Touch I2C / interrupt | SDA = D4, SCL = D5 (shared with RTC); TP_INT = D7 | schematic, library header |
| Other pins | SD_CS = D2; battery sense = A0/D0 through KE switch position 1; LCD reset is not on a XIAO pin | schematic |
| Touch controller | CHSC6X at 0x2E; datasheet names CHSC6413 | library header, LCD datasheet |
| Display driver | GC9A01, 240 x 240, 4-wire SPI; logic 4 mA typ / 6 mA max at 2.8 V; 2 backlight LEDs, 20 mA max each | LCD datasheet |
| STEP / 3D | Wiki links GrabCAD: https://grabcad.com/library/seeed-studio-round-display-for-xiao-1 (returned 403 to me, so file format UNCONFIRMED). Shell STL: https://files.seeedstudio.com/wiki/round_display_for_xiao/Round-Display-shell-3D-Model.stl (a 96 x 48 x 17.5 mm watch case, not the board) | wiki |
| Sleep / standby current | None documented. Seeed lists only "5 V @ 35 mA" and "3.7 V @ 37 mA" | wiki, product page |

- **Pin budget:** the display takes every XIAO edge pin except D2 and D9 (free only if no SD card is used). D0 and D6 are freed by switching KE off, at the cost of battery sensing and backlight control. Hall A, Hall B and the LED data line need three pins, so plan this first.
- **Battery connector:** wiki and product page say JST 1.25; the schematic block diagram says "JST 2.0". Measure before buying a cell.
- **Charge current:** the schematic notes Rset = 2.4 k, 400 mA; the Seeed page says about 485 mA. Either is about 1C for a 400 mAh cell.
- **nRF52840 support:** the library header has a build branch for the XIAO nRF52840.

## 2. Display alternatives

| Part | Source, price, stock | Mechanical | Notes |
|---|---|---|---|
| Sharp LS014B7DD01, 1.39 in round memory LCD, 280 x 280 | DigiKey: $43.68 (1), $35.38 (12); 835 in stock; status Obsolete. Future: 0 stock, MOQ 480, 28 weeks (snippet). Mouser, Arrow: no listing found | Viewing area 37.48 x 37.28 mm. Outline, thickness, connector UNCONFIRMED | Interface is 6-bit parallel, not SPI; impractical on a XIAO |
| Waveshare 1.28inch LCD Module (SKU 19192) | $14.99; stock not shown | 40.4 x 37.5 mm, round part 37.5 mm; display 32.4 mm; thickness not stated | GC9A01, SPI, PH2.0 8-pin, no touch |
| Waveshare 1.28inch Touch LCD (SKU 24155) | $18.99; stock not shown | 39.89 x 38.50 mm, round part 38.5 mm; display 32.4 mm; thickness not stated | GC9A01 + CST816S, GH1.25 13-pin |
| Adafruit 6178, 1.28 in round TFT | $17.50; in stock | 42.4 x 36.2 x 5.4 mm; 8.3 g | GC9A01A, EYESPI 18-pin FPC, microSD, no touch |

## 3. Bearing 6810-2RS / 61810-2RS (50 x 65 x 7 mm)

| Source | Price | Stock | Confirmed data |
|---|---|---|---|
| VXB | $24.99 (page also shows $34.99 with the sale/regular labels swapped) | Not stated | 50 x 65 x 7, chrome steel, 2RS, Cr 6,400 N, C0 5,800 N, 5,300 rpm; mass not listed |
| McMaster-Carr 4668K273 | Not shown to the fetcher: UNCONFIRMED | "In stock" | 50 x 65 x 7, sealed, 440C stainless |
| Acorn (Timken 61810-2RS) | $32.72 | Not stated | 50 x 65 x 7; mass 0.051 kg |
| Simply Bearings (UK), 61810-2RS1-EU budget | £9.03 ex VAT | Page shows both "In stock" and "Sold out" | 50 x 65 x 7, Cr 6.6 kN, C0r 6.1 kN |
| Zoro (PRX 61810-2RS) | $16.39 (snippet; page 403) | UNCONFIRMED | n/a |

Amazon and Misumi listings were not found. The SKF page did not render, so there is no SKF mass figure.

## 4. Magnets (about 3 x 2 mm, axial, N42 or better, 30+ pieces)

| Source | Part | Grade | Size / tolerance | Price | Stock |
|---|---|---|---|---|---|
| supermagnete.de | S-03-02-N | N48, Ni-Cu-Ni, axial | 3 x 2 mm, ±0.1 mm; 0.11 g; 80 °C max | €4.80 per 20-pack (€0.24 each; €0.21 each from 60), incl. VAT | About 373,160 pieces |
| The Magnet Baron (US) | 100 pcs 3 x 2 mm | N52, NiCuNi, axial | No tolerance listed | $15.99 per 100 | Page shows "Sold out" and "Add to cart": unclear |
| K&J Magnetics | D21 (N42) or D21B-N52 (black nickel) | Axial | 1/8 x 1/16 in (3.18 x 1.59 mm), ±0.004 in | D21 $1.10 at qty 1-49 (snippet; site returned 403, UNCONFIRMED) | UNCONFIRMED |
| DigiKey | Comus M1219-2 | N30H only | 3.0 x 2.0 mm | About $0.65 (snippet) | 174 (snippet) |

DigiKey has no 3 x 2 mm axial part at N42 or above that I could find; the Radial Magnets 9098 (3 x 2.5 mm) is N35SH and listed as diametric. No Amazon listing was found.

## 5. Hall-effect latches

### (i) Through-hole TO-92

| Part | Supply | Supply current | Power-on | Operate / release (min / typ / max, mT) | Output | DigiKey |
|---|---|---|---|---|---|---|
| TI DRV5013ADQLPG | 2.5-38 V (DigiKey lists 2.7 V) | 2.7 mA typ; 3.5 mA max | 35 µs typ, 50 max | BOP 1 / 2.7 / 5; BRP -5 / -2.7 / -1 | Open drain, 30 mA | $1.10 (1), $0.919 (10); 8,738 in stock |
| TI DRV5013AGQLPG | same | same | same | BOP 3 / 6 / 9; BRP -9 / -6 / -3 | same | $0.91, 5,117 (aggregator snippet, UNCONFIRMED) |
| TI DRV5013BCQLPG | same | same | same | BOP 6 / 12 / 18; BRP -18 / -12 / -6 | same | Active per TI; price and stock not checked |
| TI DRV5011ADLPG | 2.5-5.5 V | 2.3 mA typ, 3 max | 40 µs typ, 70 max | BOP 0.6 / 2 / 3.8; BRP -3.8 / -2 / -0.6 | Push-pull | $0.91 (1), $0.759 (10); 1,819 in stock |
| Honeywell SS460S | 3-24 V | 6 mA max (DigiKey) | Not read | ±5.5 mT (DigiKey) | Open collector | $1.60 (1); 5,787 in stock |
| Silicon Labs Si7202-B-01-IB | 1.7-5.5 V | 0.4 µA typ | n/a | BOP 0.5 / 1.0 / 1.5 | Push-pull | Not checked; samples at 5 Hz, too slow |

- The DRV5013 LPG package is orderable in AD, AG and BC only; FA is not offered in LPG.
- Honeywell SS360NT/ST are the SOT-23 versions of the SS460S, not through-hole. I did not read the Honeywell datasheet itself.

### (ii) Micropower, 100 Hz or faster

| Part | Package | Supply | Average current | Sample rate | BOP / BRP | DigiKey |
|---|---|---|---|---|---|---|
| ABLIC S-5724DNBL1-M3T1U | SOT-23-3 | 1.6-3.5 V | 26 µA typ (DigiKey: 45 µA max) | 1.25 ms cycle, about 800 Hz | 3.0 mT typ (DigiKey ±4 mT) | $0.96 (1), $0.803 (10); 2,990 in stock; open drain |
| ABLIC S-5725CNBL9-M3T1U | SOT-23-3 | 2.7-5.5 V | 13 µA typ, 20 max | 6.05 ms typ (12 max), about 165 Hz | ±1.5 mT per DigiKey; option code "9" UNCONFIRMED | $1.15 (1); 5,583 in stock; open drain |
| ABLIC S-5725DNBL1-M3T1U | SOT-23-3 | 2.7-5.5 V | 60 µA typ, 90 max | 1.25 ms, about 800 Hz | 3.0 mT typ | Not stocked; 3,000 MOQ, 16 weeks |
| TI DRV5012AEDMRR | X2SON-4, 1.1 x 1.4 mm only | 1.65-5.5 V | SEL low: 1.3 µA at 1.8 V, 1.6 µA at 3 V. SEL high: 142 µA at 1.8 V, 153 µA at 3 V | 20 Hz or 2.5 kHz, pin-selectable | BOP 0.6 / 2 / 3.3; BRP -3.3 / -2 / -0.6 | $0.44 (1); 6,610 in stock |
| Melexis MLX92213ELD-AAA-000-RE | UTQFN-6, 1.5 x 2 mm only | 1.6-3.6 V | 48 µA typ at 3 V (86 max) | 1.3 ms period (0.7-1.9), about 770 Hz | BOP 0.5 / 2 / 4 at 25 °C | $0.54 (1); 35,358 in stock |
| Melexis MLX92212LSE-AAA | TSOT-3L | 2.5-5.5 V | 2.1 mA typ, continuous | Continuous | BOP 0.6 / 2.0 / 3.8 | Not checked; not micropower |

Parts on your list that do not qualify:
- **ABLIC S-5716:** an omnipolar/unipolar switch, not a latch; 2.7-5.5 V, 50 ms cycle.
- **AKM AK8771:** 1.6-5.5 V, but distributor listings show a 4-pin DFN/SON and one marks it obsolete (snippets, UNCONFIRMED).
- **Silicon Labs:** the low-voltage latches are the Si7202 family; Si7201 parts are switches. All Si7202 variants sample at 5 Hz. The Si7206-B-00-IV does 100 Hz but needs 3.3-26.5 V and 950 µA.
- **Diodes Inc:** AH1711-AH1714 are SOT-23 latches at 2.4-5.5 V and 3.2 mA max, so not micropower. Their 1.6-3.6 V micropower parts (AH1390, AH1925, AH3360) are switches (snippets).

The S-5724 cycle code (D = 1.25 ms) is decoded from the S-5725 datasheet's naming table and matches ABLIC's S-5724 page and DigiKey's 45 µA figure. I could not open the S-5724 PDF itself.

## 6. M4 spring ball plungers

| Source | Part | Body length | Ball | Projection | Initial / final force | Price |
|---|---|---|---|---|---|---|
| McMaster-Carr | 85015A46 (stainless body, 440C ball); also 3391A31, 2277A51, 2191A11 | 9 mm | 2.5 mm | 0.8 mm | 0.9 / 2.3 lbf (4.0 / 10.2 N) | Not shown to the fetcher: UNCONFIRMED |
| KIPP | K0309.04 (steel, standard spring) | 9 mm | 2.5 mm | 0.8 mm | 4 / 10 N | UNCONFIRMED |
| KIPP | K0309.204 (reinforced) | 9 mm | 2.5 mm | 0.8 mm | 12 / 22 N | UNCONFIRMED |
| TE-CO | 64001 (303 stainless body) | 9.00 mm | 2.50 mm | 0.80 mm | 0.90 / 2.25 lbf | $14.08 list; quantity not stated (Zoro sells similar in packs of 5) |
| Misumi | BMPJ4 (light load, fine thread M4 x 0.5) | 9 mm | 2.5 mm | UNCONFIRMED | 2 / 4.9 N | UNCONFIRMED |
| Misumi | BSML4 (light load, coarse M4, stainless long body) | 15 mm | 2.5 mm | about 0.7 mm | 1.9 / 4.9 N | UNCONFIRMED |
| Misumi | BPK4 (short type, coarse M4) | 6 mm | 2.5 mm | about 0.8 mm | 1.1 / 3.7 N | UNCONFIRMED |

- The Misumi rows come from text extraction of a 2014 UK catalogue page, where column alignment is imperfect. The live Misumi page returned 403. Confirm on Misumi before ordering.
- Misumi notes its M3 and M4 types have no screwdriver slot at the ball end.
- Vlier and Amazon listings were not found.

## 7. Side-emitting NeoPixel strip

| Part | LEDs/m | Width | Pitch | Price | Stock |
|---|---|---|---|---|---|
| Adafruit 3635 (black, 90 LED) | 90 | 8 mm | 11 mm | $26.95 per 1 m reel | Out of stock |
| Adafruit 3634 (black, 120 LED) | 120 | 10 mm as listed (differs from 3635; verify) | 8 mm | $34.95 per 1 m reel | 63 in stock |

- Neither page names the LED chip, so "SK6812 4020" is UNCONFIRMED. Thickness is not listed.
- A 49 mm ring is 153.9 mm round. At 11 mm pitch, 14 LEDs close it almost exactly (154 mm); 13 LEDs leave an 11 mm gap.

## 8. Battery

| Part | Capacity | Dimensions | Connector | Price / stock | Fits 44 mm dia x 7 mm pocket? |
|---|---|---|---|---|---|
| SparkFun PRT-13851 (the 502535 class) | 400 mAh | 26.5 x 36.9 x 5 mm | JST-PH 2 mm | $7.98; in stock | No: diagonal 45.4 mm |
| Adafruit 4236 | 420 mAh | 35 x 24 x 5.2 mm; 8.8 g | JST-PH, 25 mm lead | $6.95; 4 in stock | Yes: diagonal 42.4 mm, tight |
| Adafruit 2750 | 350 mAh | 36 x 19.6 x 5.2 mm; 8.2 g | JST-PH, about 10 cm lead | $6.95; in stock | Yes: diagonal 41.0 mm |
| Adafruit 1578 | 500 mAh | 29 x 36 x 4.75 mm; 10.5 g | JST-PH, 102 mm lead | $7.95; in stock | No: diagonal 46.2 mm |
| Adafruit 3898 | 400 mAh | about 36 x 17 x 7.8 mm | JST-PH, 25 mm lead | $6.95; in stock | No: too thick |
| Jauch LP503030JU | 450 mAh typ, 430 min; about 10 g | Nominal 5 x 30 x 30 by name; drawing not extracted: UNCONFIRMED | Wires, PCM and 10 k NTC | DigiKey listing not confirmed | Probably (diagonal about 42.4 mm before the PCM) |

- All five Adafruit and SparkFun cells state built-in protection.
- The Adafruit 4236 page also carries a second, conflicting dimension field (55 x 35 x 3.5 mm).
- All of these have JST-PH 2.0 mm plugs, while the Round Display socket is JST 1.25 mm. Re-terminate, or solder to the XIAO's battery pads (from memory, not re-checked).

## 9. USB-C power breakout

| Part | Price / stock | Dimensions | 5.1 k CC resistors |
|---|---|---|---|
| Adafruit 4090 (horizontal, "Downstream Connection") | $2.95; in stock | 20.4 x 14.2 x 5.0 mm; 1.3 g | Fitted |
| Pololu 2585 (usb07a) | $4.95 (snippet of Pololu's page) | 0.8 x 0.6 x 0.18 in (20.3 x 15.2 x 4.6 mm); 1.3 g | 5.11 k on CC1 and CC2 (snippet) |
| SparkFun BOB-15100 | $4.95; in stock | 22.1 x 14 x 4.9 mm | Not stated on the fetched page; a snippet says 5.1 k per schematic |

Adafruit also sells vertical (5993) and sunken (6050) versions at $2.95; I did not check their dimensions.

## Recommended picks

- **Display:** Seeed Round Display from DigiKey ($18, 91 in stock). The 43 mm glass and 39 mm board sit comfortably in the 51 mm cup. Measure the stack height on the bench before freezing the 12 mm cup, and write firmware for the CHSC6X touch chip.
- **Bearing:** VXB 6810-2RS ($24.99) for a US order; use 0.051 kg for mass. McMaster 4668K273 is the stainless option once you see its price.
- **Magnets:** supermagnete S-03-02-N, two 20-packs (€9.60), for a true 3.00 x 2.00 mm ±0.1 part at N48. K&J D21 is the US fallback, but it is 3.18 x 1.59 mm, so the pockets change.
- **Through-hole latch:** TI DRV5011ADLPG. It is push-pull (no pull-ups), draws 2.3 mA and powers up in 40 µs, so firmware can gate it from a GPIO. DRV5013ADQLPG is the deeper-stock fallback but is open drain and draws 2.7 mA.
- **Micropower latch:** ABLIC S-5724DNBL1-M3T1U. It is the only in-stock SOT-23 latch I found that runs from 1.6 V and samples near 800 Hz at 26 µA. Use a high-value external pull-up, because an MCU internal pull-up would draw far more than the sensor. Keep it on the 3V3 rail; its maximum is 3.5 V.
- **Sensitivity:** choose the most sensitive variants. My own on-axis estimate (not from a page) for a 3 x 2 mm N48 disc is roughly 28-54 mT at 2.7-3.7 mm, so even DRV5013BC would switch, but AD or DRV5011 keeps the edges nearest the pole boundaries.
- **Plungers:** Misumi BPK4 (1.1 / 3.7 N, 6 mm long) or BMPJ4 (2 / 4.9 N, 9 mm, fine thread) meet the 2-5 N target. The McMaster and KIPP 9 mm parts are the easy buy but give a much stiffer detent.
- **LED strip:** Adafruit 3635 is the right geometry (8 mm wide, 14 LEDs close the ring) but is out of stock. 3634 is in stock; verify its width first.
- **Battery:** Adafruit 4236 (420 mAh, 35 x 24 x 5.2 mm) fits the round pocket; the SparkFun 502535-size cell does not. Only 4 were in stock, so Adafruit 2750 (350 mAh) is the fallback.
- **USB-C:** Adafruit 4090, the cheapest, with 5.1 k resistors confirmed on the page.

## UNCONFIRMED

- Round Display total thickness with and without a XIAO; GrabCAD file format; any sleep current; battery connector pitch (1.25 vs 2.0 mm conflict in Seeed's own documents).
- Sharp LS014B7DD01 outline, thickness and connector; Mouser and Arrow availability.
- Waveshare module thicknesses and stock.
- McMaster prices for the bearing and the plungers; bearing mass from a manufacturer page (0.051 kg is from one distributor).
- Zoro bearing price; all Amazon listings (none found for any item).
- K&J Magnetics price, stock and pack size (site blocked the fetcher).
- DRV5013AGQLPG and BCQLPG live DigiKey price and stock; MLX92212 price; Honeywell SS460S datasheet values; AK8771 package and status; Diodes AH171x figures.
- S-5724 cycle-time code (not read from its own PDF); S-5725 "L9" sensitivity code.
- Misumi plunger part numbers, forces, prices and stock; KIPP price.
- Adafruit strip LED chip type and thickness; 3634 width.
- Jauch LP503030JU dimensions and distributor stock.
- Pololu price and resistor fit (snippet only); SparkFun BOB-15100 resistor fit.

## URLs relied on

Seeed display
- https://wiki.seeedstudio.com/get_start_round_display/
- https://wiki.seeedstudio.com/seeedstudio_round_display_usage/
- https://www.seeedstudio.com/Seeed-Studio-Round-Display-for-XIAO-p-5638.html
- https://files.seeedstudio.com/Bazaar/product_pdf/104030087.pdf
- https://files.seeedstudio.com/wiki/round_display_for_xiao/GJX0128A4-15HY_Datasheet.pdf
- https://files.seeedstudio.com/wiki/round_display_for_xiao/SeeedStudio_Round_Display_for_XIAO_v1.1_SCH_230407.pdf
- https://files.seeedstudio.com/wiki/round_display_for_xiao/round-display-v1.1-pinout.png
- https://files.seeedstudio.com/wiki/round_display_for_xiao/round-pinout.png
- https://files.seeedstudio.com/wiki/round_display_for_xiao/Round-Display-shell-3D-Model.stl
- https://raw.githubusercontent.com/Seeed-Studio/Seeed_Arduino_RoundDisplay/main/src/lv_xiao_round_screen.h
- https://grabcad.com/library/seeed-studio-round-display-for-xiao-1 (403)
- https://www.digikey.com/en/products/detail/seeed-technology-co-ltd/104030087/18724505

Display alternatives
- https://www.digikey.com/en/products/detail/sharp-microelectronics/LS014B7DD01/23349347
- https://futureelectronics.com/p/electromechanical--switches--hardware-accessories/ls014b7dd01-sharp-C000048067 (snippet)
- https://www.waveshare.com/1.28inch-lcd-module.htm
- https://www.waveshare.com/1.28inch-touch-lcd.htm
- https://www.adafruit.com/product/6178

Bearing
- https://vxb.com/products/6810-2rs-bearing-50x65x7-sealed
- https://www.mcmaster.com/products/bearings/bearing-trade-number~6810-2rs/
- https://www.acorn-ind.co.uk/p/timken/single-row-deep-groove-ball-bearings/61810-2rs-timken
- https://simplybearings.co.uk/shop/p170210/68102RS-Budget-Rubber-Sealed-Thin-Section-Deep-Groove-Ball-Bearing-50x65x7mm/product_info.html
- https://www.zoro.com/tritan-radial-ball-bearing-ps-50mm-61810-2rs-61810-2rs-prx/i/G2727630/ (403; snippet)

Magnets
- https://www.supermagnete.de/eng/disc-magnets-neodymium/disc-magnet-3mm-2mm_S-03-02-N
- https://themagnetbaron.com/products/100pcs-3mm-x-2mm-1-8-x-1-16-disc-magnets
- https://kjmagnetics.com/proddetail.asp?prod=D21 (403; snippet)
- https://kjmagnetics.com/d21b-n52-neodymium-disc-magnet (snippet)
- https://www.digikey.ca/en/products/detail/comus-international/M1219-2/11562464 (snippet)
- https://www.digikey.ca/en/products/detail/radial-magnets-inc/9098/22935757 (snippet)

Hall sensors
- https://www.ti.com/lit/ds/symlink/drv5013.pdf
- https://www.ti.com/lit/ds/symlink/drv5011.pdf
- https://www.ti.com/lit/ds/symlink/drv5012.pdf
- https://www.ti.com/lit/ds/symlink/drv5015.pdf
- https://www.digikey.com/en/products/detail/texas-instruments/DRV5013ADQLPG/5031901
- https://www.digikey.com/en/products/detail/texas-instruments/DRV5011ADLPG/11625531
- https://www.digikey.com/en/products/detail/texas-instruments/DRV5012AEDMRR/7650230
- https://allaboutcircuits.com/electronic-components/datasheet/DRV5013AGQLPG--Texas-Instruments (snippet)
- https://www.melexis.com/-/media/files/documents/datasheets/mlx92213-datasheet-melexis.pdf
- https://www.melexis.com/-/media/files/documents/datasheets/mlx92212-datasheet-melexis.pdf
- https://www.digikey.com/en/products/detail/melexis-technologies-nv/MLX92213ELD-AAA-000-RE/3644954
- https://ablic.com/en/semicon/datasheets/sensor/magnetism-sensor-ic/s-5716
- https://ablic.com/en/semicon/datasheets/sensor/magnetism-sensor-ic/s-5724
- https://ablic.com/en/semicon/datasheets/sensor/magnetism-sensor-ic/s-5725
- https://www.glyn.de/Daten/Datenblaetter/Ablic/S5725_E.pdf
- https://www.digikey.com/en/products/detail/ablic-inc/S-5724DNBL1-M3T1U/15996661
- https://www.digikey.com/en/products/detail/ablic-inc/S-5725CNBL9-M3T1U/6118988
- https://www.digikey.com/en/products/detail/ablic-inc/S-5725DNBL1-M3T1U/4903086
- https://atta.szlcsc.com/upload/public/pdf/source/20190920/C430238_294CD63577D43D9A349D1F80C03F58E8.pdf (Si720x datasheet copy)
- https://www.digikey.com/en/products/detail/honeywell-sensing-and-productivity-solutions/SS460S/3306006
- https://www.mouser.com/pdfDocs/AH1711_AH1712_AH1713_AH1714.pdf (503; snippet)
- https://www.digikey.ca/en/products/detail/diodes-incorporated/AH1712-SA-7/17736624 (snippet)

Plungers
- https://www.mcmaster.com/products/plungers/thread-size~m4-1/
- https://www.marek.eu/data/katalogove-listy/kipp/K0309.pdf
- https://catalog.te-co.com/item/metric-ball-plungers/ball-plungers-metric---ss-body--ss-ball/64001
- https://uk.misumi-ec.com/pdf/fa/2014/P1_1765-1766_F24_EN.pdf

LED strip, battery, USB-C
- https://www.adafruit.com/product/3635
- https://www.adafruit.com/product/3634
- https://www.sparkfun.com/products/13851
- https://www.adafruit.com/product/4236
- https://www.adafruit.com/product/2750
- https://www.adafruit.com/product/1578
- https://www.adafruit.com/product/3898
- https://jauch.com/downloadfile/6656dfa0259dd598ff0561692b13c1f98/lp503030ju.pdf
- https://www.adafruit.com/product/4090
- https://www.sparkfun.com/products/15100
- https://www.pololu.com/product/2585 (snippet)

