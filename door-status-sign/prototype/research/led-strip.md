<!-- Research notes gathered by an automated web search on 10 Dec 2026. Prices and stock are as seen that day; items marked UNCONFIRMED were not verified on a vendor page. -->


# Strip sourcing for the light-frame prototype (pages fetched 10 Dec 2026)

Nothing was bought and no forms were submitted. Prices are as displayed on the page, before shipping and tax. "(calc)" means I derived the figure (for example pitch = 1000 / LEDs per metre); it is not on the page. URL references [U1] to [U33] are listed under the table.

## 1. Strip candidates

| # | Vendor / exact name / SKU | URL | Price seen (USD) / length | Stock seen | Width | Thickness incl. LEDs | LED package / pixel IC | LEDs/m, pitch | Supply | Cut points |
|---|---|---|---|---|---|---|---|---|---|---|
| **Top-emitting, narrow** | | | | | | | | | | |
| 1 | Adafruit "Ultra Skinny NeoPixel 1515 LED Strip 4mm wide - 0.5 meter long - 75 LEDs", ID 4368 | U1 | $24.95 / 0.5 m | Out of stock | 4 mm | Not on page; linked strip datasheet drawing shows 0.22 mm (appears to be the FPC only) | "NeoPixel with 1515 RGB LED"; IC not named on page (Adafruit sells the bare 1515 LED as SK6805-E-J, ID 4492) | 150/m; cut lines every 7 mm (page), 6.66 mm (datasheet) | "Operating Voltage: 5VDC"; red wire labelled 3-5VDC | Every LED |
| 2 | Superlightingled "SK6805 RGB Individually Addressable LED Strip Light - DC5V Ultra Narrow 4mm 75LEDs 1.64ft/0.5m", model SK6805-5V-75W4 | U2 | $18.98 / 0.5 m; 1 m option +$19.00 | "Various options in stock" | 4 mm | Listed "H2.5mm" | SMD1515, SK6805 (page intro says "SK6805-EC10", spec table says SMD1515) | 75 per 0.5 m; 6.66 mm | DC5V | Every LED, 6.66 mm |
| 3 | Superlightingled "Super Thin 4mm WS2812C 2020 Pixel RGB LED Strip 1m 200 LEDs", model WS2812C-2020-200W4 | U3 | $12.98 / 1 m (list $20.98) | "Various options in stock" | "4mm/3mm" | Not stated | SMD2020 with built-in WS2812C | 200/m; 5 mm | DC5V (12 V option +$4) | Every LED (5 mm) |
| 4 | BTF-LIGHTING "4mm Ultra-Narrow SK6805 RGBIC Addressable LED Strip Light, DC 5V, 2020 SMD, IP30"; SKU 20205V1M200L4MMSPIRGBW30 (200/m), 20205V1M100L4MMSPIRGBW30 (100/m), 20205V1M60L4MMSPIRGBW30 (60/m) | U4 | $15.00 / 1 m (200/m); $11.42 / 1 m (100/m); $7.14 / 1 m (60/m) | In stock, "Only 90 left" | 4 mm | 1.52 mm (page image) | 2020 SMD, "SK6805 RGB IC" | 200/m at 5 mm; 100/m at 10 mm; 60/m at 16 mm | DC5V | Every LED |
| 5 | BTF-LIGHTING "SMD 2020 WS2812B RGB LED Strip 5mm Ultra Narrow, 160 LEDs/m DC5V", SKU 20205V1M160L5MMRGBICW30. Amazon ASIN B0DWXHKYMG, model HD-5V-2020-160L-W-IP30-SPI | U5, U6 | $13.99 / 1 m (2 m $21.99) on btf-lighting.com; $15.99 / 1 m on Amazon | Site: in stock, "Only 18 left". Amazon: "Only 14 left in stock" | 5 mm | Not stated | 2020 SMD, labelled "WS2812B" | 160/m; 6.25 mm (calc) | DC5V | Every LED; soldered joint every 50 cm |
| 6 | BTF-LIGHTING "0807SMD Ultra Narrow 2.7MM WS2812B RGBIC 160LEDs ... DC 5V", SKU 08075V1M160L207MMRGBICW30. Amazon ASIN B0DWWX887C, model HD-5V-0807-160L-W-IP30-SPI | U7, U8 | $8.00 / 1 m on site; $13.99 / 1 m on Amazon | Site: in stock, "Only 11 left". Amazon: In Stock | 2.7 mm (Amazon says 2.77 mm) | Not stated | "0807" SMD, "WS2812B IC" | 160/m; 6.25 mm (calc) | DC5V | Every LED; joint every 50 cm |
| 7 | Superlightingled "SK6812 RGB 3535SMD 60LEDS/M DC5V 4MM-Wide ...", model SK6812-3535-60W5 | U9 | $5.98 / 1 m (list $9.98) | "Various options in stock" | 4 mm | Listed H 2.5 mm | SK6812 3535 | 60/m; 16.7 mm (calc) | DC5V | Every LED |
| 8 | Superlightingled "SK6805 SMD2427 RGB 144LEDS/M DC5V Ultra Slim 5MM-Wide ... 1m", model SK6805-5V-144W5 | U10 | $29.98 / 1 m | "Sold Out" | 5 mm | Listed H 2.5 mm | SK6805, SMD2427 | 144/m; 6.94 mm (calc) | DC5V | Every LED |
| 9 | Adafruit "Mini Skinny NeoPixel Digital RGB LED Strip - 144 LED/m - 1m", ID 2969 (white), 2970 (black) | U11, U12 | $59.95 / 1 m (2969); $49.95 / 1 m (2970) | 2969 In stock; 2970 Out of stock | 7.5 mm bare; 10.4 mm with casing | 4.3 mm with casing | "Mini" LEDs; SK6812 datasheet linked | 144/m; cut every 7 mm | 5VDC, do not exceed 6VDC | Every LED |
| **Addressable COB** | | | | | | | | | | |
| 10 | BTF-LIGHTING "FCOB RGB IC 160 Pixels/m LED Strip DC5V, Individually Addressable COB Lights 5mm PCB", SKU FCOB1M5V160LRGBICW30. Amazon ASIN B0CNXKSWD7, model FCOB-5V-160L-W-IP30-SPI-5MM | U13, U14 | $8.00 / 1 m on site; $13.99 / 1 m on Amazon | Site: in stock, "Only 120 left". Amazon: In Stock | 5 mm | 2.3 mm (page image) | FCOB; site says IC "XGB1338 (Similar WS2812B)"; Amazon bullet says "WS2811 IC" | 160/m; 6.25 mm (calc) | DC5V, max 8 W/m | Every 12.5 mm (2 LEDs); joint every 0.5 m |
| 11 | Superlightingled "Arduino UNO Controllable Individually Addressable WS2812B COB LED Strips - DC5V Super Density 160Chips/m", model FSLCOB-5V-WS2812BX160, option "5V Slim 5mm 160/m" | U15 | $22.98 / 5 m (list $40.98) | "Various options in stock" | 5 mm | "Strip Height: 2.5mm" | COB, WS2812B | 160/m | 5 V, 12-13 W/m | 12.5 mm |
| 12 | Superlightingled "Programmable Micro 3mm 5V WS2812 160 COB Drone LED Strip 1-Meter", model FCOB-2812-2.7MM-160 | U16 | $7.98 / 1 m | "Various options in stock" | 2.7 mm | Not stated | COB, WS2812 | 160 per m | DC 5V, 14 W | 12.5 mm |
| 13 | Superlightingled "5V 2mm Very Slim RGB Independently Addressable LED Strip COB Tape Light", model FSLCOB-WS2812-800DW2.7 | U17 | $36.98 / 5 m | "Various options in stock" | 2.7 mm | Not stated | COB with 1010 chips, WS2812 | 160/m | DC 5V, 12 W/m, 160 lm/m | 12.5 mm |
| 14 | Waveshare "RGB Colorful COB LED Strip, WS2812B Control Chips", RGB-27-5V-160D-1M (SKU 34160) and -5M (SKU 34159) | U18, U19 | "$6.99 - $29.99" shown across the 1 m and 5 m options | Not shown in fetched text | 2.7 mm FPC | Not stated | COB, WS2812B | 160/m | 5 V, 12 W/m | 12.5 mm; wiki also says 12 segments per metre (83.3 mm), one IC per segment |
| **Side-emitting** | | | | | | | | | | |
| 15 | Superlightingled "5 Volts 4mm Super Slim SK6812 144 RGB Side Fire LED Strip", model SK6812-4020SIDE-144W4 | U20 | $17.98 / 1 m | "Various options in stock" | 4 mm FPCB | Not stated | SMD4020 + SK6812 | 144/m; 6.94 mm | 5 V, 14.4 W/m | Every LED |
| 16 | Superlightingled "Mini 4mm 120LEDs Side Emitting SK6812 4020 Addressable RGB LED Strip 1m Per Roll", model SK6812-4020SIDE-120W4 | U21 | $18.98 / 1 m (list $22.98); 5 m +$54 | "Various options in stock" | Title "4mm"; spec table and option say 5 mm | Not stated | SMD4020 + SK6812 | 120/m; 8.33 mm | 5VDC, 14.4 W/m | Every LED |
| 17 | Superlightingled "5-Volt SK6812 144 Mini 5mm Blackboard RGB Side Lit LED Strip", model SK6812-4020SIDE-144W5B | U22 | $20.98 / 1 m (list $23.98) | "Various options in stock"; page says this version needs a minimum order quantity | 5-6 mm | Not stated | SMD4020 + SK6812 | 144/m; 6.94 mm | 5 V, 15 W/m | Every LED |
| 18 | Adafruit "NeoPixel LED Side Light Strip - Black 120 LED", ID 3634 | U23 | $34.95 / 1 m | "63 in stock" | "Strip width: 10mm" (sold in weatherproof sheathing) | Not stated | Not named on page | 120/m; 8 mm | Not stated (5 V adapter suggested) | Page says only "a cut line halfway down the strip" |
| 19 | Adafruit Side Light Strip Black 90 LED (ID 3635) and 60 LED (ID 3636) | U24, U25 | $26.95 / 1 m; $17.95 / 1 m | Both Out of stock | 8 mm | Not stated | Not named | 90/m at 11 mm; 60/m at 17 mm | Not stated | As above |
| 20 | Adafruit "Side Light NeoPixel LED PCB Bar - 60 LEDs - 120 LED/meter - 500mm Long", ID 3729 | U26 | $19.95 / 0.5 m | In stock | 5 mm | 4 mm (500 x 5 x 4 mm) | SK6812 side | 120/m; 8.3 mm | DC 5V, 15 W/m | Rigid FR4, not to be bent |
| 21 | Adafruit "Dual Edge Side-Light NeoPixel LED Strip with 120 LEDs per meter", ID 4911 | U27 | $64.95 / 1 m | "3 in stock" | 10 mm PCB (datasheet) | Not stated | 4020 RGB, SK6812 | 60 pixels/m (two LEDs each) | DC5V | Every 16.67 mm |
| **S-shape / zig-zag** | | | | | | | | | | |
| 22 | Superlightingled "SK6805 SMD2427 S Shape 60LEDS/M DC5V Ultra Slim 5MM-Wide ...", model SK6805-5V-60W5S | U28 | $62.98 / 5 m (list $74.98); 5 m only | "Various options in stock" | 5 mm | Listed H 2.5 mm | SK6805, SMD2427 | 60/m; 16.7 mm (calc) | DC5V, 4.5 W/m | Every LED |
| 23 | Superlightingled "Zig Zag S Type TX1812 WS2812 6mm Small 60LEDs/m ...", model DCFLS-TX1812-5V-60S | U29 | $15.98 / 5 m (list $32.98) | "Various options in stock" | 6 mm | Listed "H0.25mm" | SMD5050, TX1812 | 60/m | 5VDC, 12 W/m | "3-LED cuttable" |
| 24 | Superlightingled "6mm Thin 5V SK6812 5050 RGB Digital S Type LED Strip 300 LEDs 16ft", model DCFLS-SK6812-5V-60S | U30 | $37.98 / 5 m | "Various options in stock" | 6 mm | Listed "H0.25mm" | SK6812 5050 | 60/m | 5VDC, 6 W/m | Every 3 LEDs (50 mm) |
| 25 | Bambu Lab "S-shape LED Strip Light (WS2812B RGB)", type KA002 | U31 | $29.99 / 5 m | InStock (page metadata) | Not stated | Not stated | WS2812B, 3535 | 60/m | DC5V | Every pixel; joint every 50 cm |
| **Analogue RGB COB, 5 V** | | | | | | | | | | |
| 26 | Superlightingled "DC5V Multi Color RGB LED Light Strip 5mm COB 576 High Density Ambient Glow", model FSLCOB-5VRGB-576W5 | U32 | $21.98 / 5 m | "Various options in stock" | 5 mm | 2.3 mm | RGB COB, common anode (+5V, R-, G-, B-), no IC | 576 LEDs/m | DC 5V, 10 W/m | 20.83 mm |
| 27 | Superlightingled "5 Volt COB LED Slim 5mm Diffused RGB LED Tape Lights Flexible", model FSLCOB-RGB-450W5-5V | U33 | $35.98 / 5 m | "Various options in stock" | 5 mm | 2.2 mm | RGB COB, 150+150+150 chips/m, no IC | 6.66 mm between same-colour chips | DC 5V, 5+5+5 W/m, 675 lm/m max | 20 mm |

Candidates checked and ruled out:
- **Adafruit 3730:** the page returns HTTP 404.
- **SparkFun 14731 and 14732:** both return HTTP 404.
- **BTF-LIGHTING addressable COB at 180 pixels/m and 420 LEDs/m:** 10 mm and 8 mm wide.
- **BTF-LIGHTING 5 V RGB COB USB kit, 576 LEDs/m:** 10 mm wide.
- **BTF-LIGHTING S-shape strips:** 12 V only (WS2811 at 6 mm wide, and WS2815).
- **Superlightingled SK6812-SIDE-120W8:** 8 mm wide, $77.98 / 5 m.
- **BTF-LIGHTING own store:** its full product feed (243 products) lists no SK6812 3535 narrow strip and no 5 V SK6812 4020 side-emitting strip.

### URLs for the table
- U1 https://www.adafruit.com/product/4368 (strip datasheet: https://cdn-shop.adafruit.com/product-files/4368/P4368+-+S004150UA3SDO-C11103-003.pdf)
- U2 https://superlightingled.com/sk6805-rgb-individually-addressable-led-strip-light-dc5v-ultra-narrow-4mm-75leds-164ft05m-p-4507.html
- U3 https://www.superlightingled.com/super-thin-4mm-ws2812c-2020-pixel-rgb-led-strip-1m-200-leds-p-5801.html
- U4 https://www.btf-lighting.com/products/4mm-ultra-narrow-rgbic-2020-addressable-led-strip
- U5 https://www.btf-lighting.com/products/ws2812b-5mm-ultra-narrow-led-strip-160leds-5v
- U6 https://www.amazon.com/dp/B0DWXHKYMG
- U7 https://www.btf-lighting.com/products/0807smd-ws2812b-ultra-slim-rgbic-individually-addressable
- U8 https://www.amazon.com/dp/B0DWWX887C
- U9 https://www.superlightingled.com/sk6812-rgb-3535smd-60ledsm-dc5v-4mmwide-digital-intelligent-addressable-led-strip-lights-328656ft-optional-p-2383.html
- U10 https://www.superlightingled.com/sk6805similar-to-sk6812-smd2427-rgb-144ledsm-dc5v-ultra-slim-5mmwide-digital-intelligent-addressable-led-strip-lights-1m328ft-per-roll-p-2459.html
- U11 https://www.adafruit.com/product/2969
- U12 https://www.adafruit.com/product/2970
- U13 https://www.btf-lighting.com/products/fcob-rgb-addressable-led-strip-dc5v-160pixels
- U14 https://www.amazon.com/dp/B0CNXKSWD7
- U15 https://www.superlightingled.com/arduino-uno-controllable-individually-addressable-ws2812b-cob-led-strips-dc5v-super-density-160chipsm-p-4471.html
- U16 https://www.superlightingled.com/programmable-micro-3mm-5v-ws2812-160-cob-drone-led-strip-1meter-p-3822.html
- U17 https://www.superlightingled.com/5v-2mm-very-slim-rgb-independently-addressable-led-strip-cob-tape-light-p-6412.html
- U18 https://www.waveshare.com/rgb-27-5v-160d.htm
- U19 https://docs.waveshare.com/RGB-27-5V-160D-5M
- U20 https://www.superlightingled.com/5-volts-4mm-super-slim-sk6812-144-rgb-side-fire-led-strip-p-6943.html
- U21 https://www.superlightingled.com/mini-4mm-120leds-side-emitting-sk6812-4020-addressable-rgb-led-strip-1m-per-roll-p-5920.html
- U22 https://www.superlightingled.com/5volt-sk6812-144-mini-5mm-blackboard-rgb-side-lit-led-strip-p-6944.html
- U23 https://www.adafruit.com/product/3634
- U24 https://www.adafruit.com/product/3635
- U25 https://www.adafruit.com/product/3636
- U26 https://www.adafruit.com/product/3729 (datasheet: https://cdn-shop.adafruit.com/product-files/3729/3729_datasheet_B60SK6812SIDEV5.pdf)
- U27 https://www.adafruit.com/product/4911 (datasheet: https://cdn-shop.adafruit.com/product-files/4911/4911_S010120IA3SA1.pdf)
- U28 https://superlightingled.com/sk6805similar-to-sk6812-smd2427-s-shape-60ledsm-dc5v-ultra-slim-5mmwide-digital-intelligent-addressable-led-strip-lights-p-3245.html
- U29 https://www.superlightingled.com/zig-zag-s-type-tx1812-ws2812-6mm-small-60ledsm-digital-rgb-led-channel-letter-strip-light-p-5652.html
- U30 https://www.superlightingled.com/6mm-thin-5v-sk6812-5050-rgb-digital-s-type-led-strip-300-leds-16ft-p-5808.html
- U31 https://us.store.bambulab.com/products/s-shape-led-strip-light-ws2812b-rgb
- U32 https://www.superlightingled.com/dc5v-multi-color-rgb-led-light-strip-5mm-cob-576-high-density-ambient-glow-p-7348.html
- U33 https://www.superlightingled.com/5-volt-cob-led-slim-5mm-diffused-rgb-led-tape-lights-flexible-p-6941.html

Other pages relied on:
- https://www.btf-lighting.com/products.json?limit=250&page=1 (BTF product feed: SKUs, prices, availability)
- https://www.amazon.com/s?k=BTF-LIGHTING+WS2812C+2020+5mm+160+LEDs
- https://www.adafruit.com/product/4492 and https://www.adafruit.com/product/4691 (bare LEDs)
- https://www.adafruit.com/product/3730 (404), https://sparkfun.com/products/14731 and https://sparkfun.com/products/14732 (404)
- BTF 12 V S-shape (ruled out): https://www.btf-lighting.com/products/12v-ws2812b-s-shape-foldable-led-strip-light-for-diy-1m-60leds-6mm-pcb-individually-addressable-dream-color-5050-rgb-pixels-tap
- Superlightingled 8 mm side strip (ruled out): https://www.superlightingled.com/sk6812-rgb-dc5v-120ledsm-side-emitting-addressable-led-strip-lights-240-4020smds-p-2387.html
- Superlightingled category pages: https://www.superlightingled.com/sk6812-4020-side-view-led-strip-c-5_120_711.html, https://www.superlightingled.com/s-type-led-strips-for-signs-c-1_593.html, https://superlightingled.com/5v-cob-led-strip-c-1_331_645.html
- Opsco site: https://www.opscoled.com/en/download/index.html, https://www.opscoled.com/en/product/details.html?id=3 (SK6812MINI), ?id=7 (SK6812SIDE-A), ?id=26 (SK6805-EC15)
- Worldsemi datasheet index: https://www.world-semi.com/products-rgbic-led.html and https://www.world-semi.com/datasheet-availability.js?v=20260901a

## 2. Pixel electrical data (from datasheets)

Opsco's own download page asks for name, phone, email and company before releasing a datasheet, so I did not use it. The Opsco figures below come from Opsco-authored PDFs hosted by distributors and by Adafruit. The Worldsemi V6/V7 PDFs come directly from world-semi.com.

| Pixel (datasheet revision) | Quiescent / static current per pixel | Drive current per channel | Supply voltage | Logic-high VIH | Datasheet URL |
|---|---|---|---|---|---|
| SK6805-EC15, 1515 (Opsco doc SK6805-EC15-001, Rev A/0, 2024-03-14) | IDD 0.5 mA typ | 4.7 / 5 / 6.3 mA (min/typ/max) | 3.5 / 5.0 / 5.5 V; limit table 3.7-5.5 V | 3.4 V min; VIL 1.8 V max | https://cdn.icstop.com/upload/pdfs/15/48/1548c2364d2e8b48070a2df21443a0c2.pdf |
| SK6805-EC15 (Rev 04, 2019-01-18, iPixel-branded copy on Adafruit) | IDD 1 mA typ | 5 mA | 3.7-5.5 V | 0.7 x VDD min; VIL 0.3 x VDD max | https://cdn-shop.adafruit.com/product-files/4492/Datasheet.pdf |
| SK6805-EC20, 2020 (Opsco Rev A2, 2021-01-20) | IDD 1 mA typ | 5 mA (6805); 12 mA (6812 variant) | 3.7-5.5 V | 0.7 x VDD min | https://atta.szlcsc.com/upload/public/pdf/source/20210825/F6342C5093FAE6E17A06E6BAF3C9666C.pdf |
| SK6805-EC10, 1.1 mm (Opsco Rev A0, 2024-03-01) | IDD 0.3 mA typ | 5 mA typ | 3.7 min, 5.0 typ, "7.5" max as printed; limit table 3.7-5.5 V | 0.7 x VDD min | https://atta.szlcsc.com/upload/public/pdf/source/20251105/E9512D11C6C7DC6E13747A59AF77D802.pdf |
| SK6805-2427 (Rev 01) | IDD 1 mA typ (table garbled in text extraction) | Not stated as a spec | 3.5-5.5 V | 3.4 V min at VDD = 5.0 V; VIL 1.6 V max | https://cdn.hackaday.io/files/272011163767584/sk6805-2427%20smd%20led%20specificaiton.pdf |
| SK6812MINI, 3535 (Opsco Rev 01) | IDD 1 mA typ | Not stated as a spec (Opsco site: SK6812 = 12 mA, SK6805 = 5 mA) | 3.5-5.5 V | 3.4 V min at VDD = 5.0 V; VIL 1.6 V max | https://cdn-shop.adafruit.com/product-files/2686/SK6812MINI_REV.01-1-2.pdf |
| SK6812MINI-C-002 (Opsco Rev A/0) | IDD 0.65 mA typ | 12 mA | 3.7-5.5 V | 0.7 x VDD min | https://atta.szlcsc.com/upload/public/pdf/source/20230612/1AB3E31BFED039B81E14909BAE6ABDE6.pdf |
| SK6812 5050 (szledcolor-branded sheet that Adafruit links from 2969/2970) | IDD 1 mA typ | Not stated | 5.2 V typ | 3.4 V (typ column) at VDD = 5.0 V; VIL 1.6 V | https://cdn-shop.adafruit.com/product-files/1138/SK6812+LED+datasheet+.pdf |
| SK6812SIDE-A, 4020 (Opsco doc SK6812SIDE-A-012, Rev B/2, 2025-11-24) | IDD 0.6 mA typ (VDD 4.5 V, outputs off) | 10 / 12 / 14.5 mA | 3.7 / 5.0 / 5.5 V | 0.65 x VDD min; VIL 0.3 x VDD max | https://atta.szlcsc.com/upload/public/pdf/source/20260416/7F98C71E7820709B6A699956F65C61C1.pdf |
| SK68XX SIDE, 4020 (Rev 04, 2019-01-16, on Adafruit) | IDD 1 mA typ | 12 mA (SK6812 SIDE); 5 mA (SK6805 SIDE) | 3.7-5.5 V | 0.7 x VDD min | https://cdn-shop.adafruit.com/product-files/4691/4691_SK68XX_SIDE_REV.04_EN_1_.pdf |
| WS2812C-2020-V6 (Worldsemi, sheet V1.1) | 1 µA max (no signal, RGB off) | 5 mA | 3.3-5.3 V; "3.3 V power supply is supported" | 0.55 x VDD min; VIL 0.7 V max | https://www.world-semi.com/downloads/datasheets/en/ws2812c-2020-v6-2.1.pdf |
| WS2812C-2020 (older Worldsemi sheet, Akizuki copy) | "Quiescent Current < 0.5mA" | 5 mA | 3.7-5.3 V | 2.7 V min; VIL 0.7 V max | https://akizukidenshi.com/goodsaffix/ws2812c-2020.pdf |
| WS2812B-2020-V6 (Worldsemi, sheet V1.4) | 1 µA max | 12 mA | 3.3-5.3 V | 0.55 x VDD min | https://www.world-semi.com/downloads/datasheets/en/ws2812b-2020-v6-1.0.pdf |
| WS2812B-V6, 5050 (Worldsemi, sheet V1.5) | 1 µA max | 12 mA | 3.3-5.3 V | 0.55 x VDD min; VIL 0.7 V max | https://www.world-semi.com/downloads/datasheets/en/ws2812b-v6-1.0.pdf |
| WS2812B-V7, 5050 (Worldsemi, sheet V1.3) | 1 µA max | Not checked (page 4 not read) | 3.3-5.3 V | 0.55 x VDD min | https://www.world-semi.com/downloads/datasheets/en/ws2812b-v7-1.0.pdf |
| WS2812B, original sheet (Adafruit copy) | Not given | Not given | 3.5-5.3 V | 0.7 x VDD min; VIL 0.3 x VDD max | https://cdn-shop.adafruit.com/datasheets/WS2812B.pdf |

What this means for your design (my arithmetic on the datasheet figures, about 650 mm of strip):
- **SK6805 / SK6812 strips have a large standing current.**
  - 1515 strip at 150/m: about 97 pixels x 0.5 to 1 mA = roughly 49 to 97 mA with the LEDs dark.
  - 2020 SK6805 strip at 200/m: 130 pixels x 1 mA = about 130 mA.
  - 4020 side strip at 144/m: about 94 pixels x 0.6 to 1 mA = roughly 56 to 94 mA.
  - This is probably as much as or more than the LED current needed for 6 to 12 lm.
- **Worldsemi V6 parts are far lower, on paper.** 130 pixels x 1 µA max is about 0.13 mA. The older WS2812C-2020 sheet allows up to 0.5 mA each, so up to about 65 mA.
- **3.3 V data into a 5 V strip.** WS2812C-2020 and the Worldsemi V6 parts accept it (2.7 to 2.75 V threshold). SK6805 and SK6812 parts do not meet spec at 5 V (3.25 to 3.5 V threshold), so they need a level shifter or a lower supply.
- **Running straight from the cell.** Only the Worldsemi V6 sheets go down to 3.3 V. The Opsco parts specify 3.5 to 3.7 V minimum and the older WS2812C-2020 sheet 3.7 V, so a cell at 3.4 V is below their rated range.

## 3. Recommended picks

**(a) Top-emitting strip on edge on the outer wall: Superlightingled WS2812C-2020-200W4 (row 3).**
- It is 4 mm wide (inside your 6 mm limit) at 5 mm pitch, the densest narrow strip found, and $12.98 for 1 m covers the 650 mm in one piece.
- It names WS2812C-2020, which has the best pixel figures for your case: 5 mA per channel, 3.3 V logic accepted at 5 V, and 1 µA standing current on the current Worldsemi sheet.
- Second source: BTF-LIGHTING 5 mm WS2812B-2020 160/m (row 5), in stock on their site and on Amazon. Its pixel is only labelled "WS2812B 2020", so the exact part is not confirmed.
- Worth ordering alongside for the "no dots" comparison: BTF-LIGHTING FCOB 5 mm 160 pixels/m (row 10, $8.00 / 1 m, 2.3 mm thick). Its continuous phosphor line should look more even, but its IC (XGB1338) has no electrical data I could find.
- I would not use the 1515 strips (rows 1 and 2) or the BTF 4 mm SK6805-2020 (row 4) on battery, because of the standing current above. The Adafruit 4368 is also out of stock and only 0.5 m long, so 650 mm would need a joint.
- If addressability is not needed, the analogue 5 V RGB COB strips (rows 26 and 27, 5 mm wide, 2.2 to 2.3 mm thick) have no pixel ICs at all, so no standing current. They need three PWM channels and the 5 V boost, and cut only every 20 to 20.83 mm.

**(b) Side-emitting strip on edge: Superlightingled SK6812-4020SIDE-144W4 (row 15).**
- It is the only side strip found that is 4 mm wide and denser than 120/m (144/m, 6.94 mm pitch, $17.98 / 1 m).
- Fallback: SK6812-4020SIDE-120W4 (row 16), but its page contradicts itself on width (4 mm in the title, 5 mm in the spec).
- The Adafruit 3634 is in stock, but its listed 10 mm width is with sheathing and the bare width is not given.
- Two cautions on this option as a whole:
  - The 4020 LED fires along the board. In a 6.5 mm deep channel its face ends up roughly 2 to 3 mm from the diffuser at about 7 mm pitch, so I expect visible dots. Turning the strip to fire at the back wall would make it indirect.
  - SK6812 SIDE is 12 mA per channel with 0.6 to 1 mA standing current per pixel and a 0.65 to 0.7 x VDD logic threshold.

**(c) S-shape strip flat on the channel back: no good off-the-shelf fit; the only candidate is Superlightingled SK6805-5V-60W5S (row 22).**
- It is the only 5 V S-shape strip found at 5 mm wide; the others are 6 mm or 12 V.
- It is a poor match: 5.0 mm strip in a 5.0 mm channel leaves no clearance, pitch is 16.7 mm with only about 4 mm to the diffuser (dots are near certain), it is sold only as 5 m for $62.98, and no edgewise bend radius is stated.
- To test the flat, forward-facing geometry, I would instead use a 2.7 mm strip in four straight runs, cut at the corners and bridged with three wires:
  - Waveshare RGB-27-5V-160D-1M (row 14) or Superlightingled FCOB-2812-2.7MM-160 (row 12) for a COB line.
  - BTF-LIGHTING 0807 2.7 mm WS2812B 160/m (row 6) for discrete LEDs.
- This leaves about 10 mm of unlit arc at each corner, and it is my suggestion, not something a vendor page describes.

## 4. UNCONFIRMED

- **Bend radius:** no page gives a minimum bend radius, flatwise or edgewise, for any strip. Whether any of them survives 8.75 mm with LEDs on the inside of the bend, or an S-strip bends edgewise round your corners, is unconfirmed. Adafruit warns the 4368 is "quite delicate" and should not be flexed repeatedly.
- **Which pixel revision is on a strip:** vendor pages name a family only. Whether "WS2812C 2020" or "WS2812B 2020" strips carry the Worldsemi V6 parts (1 µA) or older or clone parts (up to 0.5 mA or more) is unconfirmed. Measure standing current on arrival.
- **BTF-LIGHTING 5 mm 2020 strip (row 5):** exact pixel part (12 mA WS2812B-2020 or 5 mA WS2812C-2020) and thickness are not stated.
- **BTF-LIGHTING 4 mm strip (row 4):** the page says "SK6805" in 2020 size; that it is Opsco SK6805-EC20 is my inference.
- **BTF-LIGHTING FCOB 5 mm (row 10):** the site says XGB1338, the Amazon title says WS2812B and an Amazon bullet says WS2811. No datasheet found for XGB1338, so standing current, logic threshold and minimum supply are unknown.
- **Waveshare 2.7 mm COB (row 14):** the page says 160 LEDs/m cut every 12.5 mm, the wiki says 12 addressable segments per metre. Which price belongs to which length, stock status and thickness are not shown in the fetched text.
- **Superlightingled stock:** every page shows only "Various options in stock" (row 8 shows "Sold Out"); per-option stock is not shown.
- **Superlightingled thickness figures:** "H2.5mm" on the 1515 strip and "H0.25mm" on the 6 mm S-strips look like generic entries, not measurements. Thickness is not stated for rows 3, 12, 13, 15, 16 and 17.
- **Superlightingled SK6805-5V-75W4 (row 2):** intro says SK6805-EC10, spec says SMD1515 at 1.5 x 1.5 mm.
- **Superlightingled SK6812-4020SIDE-120W4 (row 16):** 4 mm or 5 mm wide.
- **Adafruit 4368:** total thickness including LEDs; the pixel IC is not named on the product page; no restock date.
- **Adafruit side-light strips 3634/3635/3636:** LED package, supply range, thickness and bare PCB width are not on the pages.
- **Adafruit 3730 and SparkFun 14731/14732:** pages return 404, so nothing could be confirmed.
- **Amazon:** prices and stock were seen for delivery to a US ZIP (Dallas 75201) and may differ elsewhere.
- **Opsco datasheets:** not downloaded from opscoled.com (contact form). Figures differ between revisions, as the table shows; the revision on any given strip is unknown.
- **WS2812B-V7:** per-channel drive current not read.
- **Light output:** I did not verify that any strip gives 6 to 12 lm through your diffuser. The only flux figures seen are vendor ones: Adafruit 4368 page R 18 / G 58 / B 8 lm, its datasheet R 42 / G 116 / B 24 lm per metre, row 13 at 160 lm/m and row 27 at 675 lm/m max.
- **Not checked:** DigiKey and Mouser stock for Adafruit parts, AliExpress or Alibaba listings, and Pololu.
