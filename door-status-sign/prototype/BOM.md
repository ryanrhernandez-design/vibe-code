# Prototype parts list: door status sign and desk selector

- **What this buys:** every part for one working prototype of both devices, as laid out in the prototype CAD (`mechanical/cad/proto.py`) and the build guide (`PROTOTYPE.md`). Nothing on this list has been ordered.
- **Cost seen:** USD $196.83 for the lines that had a USD price. That sum is the electronics ($159.70), the bearing ($24.99), the heat-set inserts ($8.15) and the battery adhesive strips ($3.99).
- **Outside that sum:** the two cells (CAD $92.92 for the pair), the magnets (EUR 21.00), three laser-cut parts (quote needed), filament, unpriced hardware, shipping and tax.
- **Biggest sourcing risk:** the cells. The only distributor-stocked cell that fits was seen on DigiKey Canada's Marketplace, and it does not ship by air. The sign's first bring-up needs no cells, so this does not hold up the rest.
- **Order in two stages:** stage 1 is everything needed to prove the light frame and bring both boards up on the bench. Stage 2 is the cells and the mechanical parts, ordered after the bought boards have been measured.

**How to read this.** Prices are list prices seen on 9 to 10 December 2026, before shipping and tax, and will have moved. Stock figures are from the same days. "Not priced" means the research found no price; those lines are left out of the sum. Prices in other currencies are shown as seen and are not converted. "Snippet" means the figure came from a search-result summary, not from the vendor's page. "Generic" parts were not researched: any distributor's equivalent will do. The detail behind each sourced row is in `research/`.

## Stage 1: order now

**Optical mock-up of the light frame.** This is the biggest open question in the design, so it comes first.

- 1 m WS2812C-2020 strip, $12.98 (the chosen strip, see Sign light).
- 1 m BTF-LIGHTING FCOB strip, $8.00 (comparison sample with a continuous light line).
- A piece of 3.0 mm opal acrylic: order the diffuser ring itself (see Parts to make), or a [Canal Plastics 2447 sheet](https://www.canalplastic.com/products/2447-white-translucent-acrylic-sheet) ("$4.25" starting price, size not stated).
- The printed test channel `stl/mockup-light-channel.stl` in white, or in any colour painted with matte white ([Krylon Fusion](https://www.zoro.com/short-cuts-krylon-fusion-all-in-one-matte-white-paintprimer-spray-paint-12-oz-k02764007/i/G306601168/), $8.65, snippet).

**Bench bring-up of both boards with the web app.**

- 3 x XIAO nRF52840 (sign, selector, spare), $31.14.
- GDEY075T7 panel with DESPI-C02 adapter, $41.42 list.
- Seeed Round Display for XIAO, $18.00.
- 4 x DRV5011ADLPG Hall latches, $3.64, and the magnets (EUR 21.00 for 100: the shop has a EUR 20 minimum order), to try the knob input by hand.
- 1 m side-emitting strip for the selector, $17.98.
- Generic: one 470 µF low-ESR capacitor, one 100 nF capacitor, two 330 ohm resistors, hook-up wire.

Priced USD items in stage 1 come to $133.16. [`ORDER-STAGE-1.md`](ORDER-STAGE-1.md) is the order sheet for this stage: one section per vendor, with the options to select.

## Sign electronics

| Item | Qty | Chosen part | Price seen | Stock seen | Key facts | Alternate |
|---|---|---|---|---|---|---|
| Microcontroller board | 1 (buy 3: sign, selector, spare) | [Seeed XIAO nRF52840, SKU 102010448](https://www.digikey.com/en/products/detail/seeed-technology-co-ltd/102010448/16652893). The plain board, not the Sense | $10.38 each at DigiKey | 1,352 at DigiKey, 4-week lead time shown | 21 x 17.8 mm; thickness not published (CAD assumes 4.5). 3.3 V regulator rated 250 mA. The 5V pin is the USB VBUS net. Arduino package "Seeed nRF52 Boards" | Same part from [Seeed](https://www.seeedstudio.com/Seeed-XIAO-BLE-nRF52840-p-5201.html): $10.99 US warehouse, $9.90 CN and DE |
| Display panel with adapter | 1 | [Good Display GDEY075T7 with DESPI-C02, bundle](https://buyepaper.com/products/gdey075t7) | $41.42 bundle list price | Page data: 23 with adapter, 73 bare. Live count unconfirmed | 7.5 in, 800 x 480, black/white, UC8179. Glass 170.2 x 111.2 x 1.25 mm. 24-pin 0.5 mm tail, 24 mm long. Adapter 41 x 22 mm, 3.3 V only; height not published (CAD assumes 4.0 with its header removed) | [Seeed 104990861](https://www.seeedstudio.com/7-5-Monochrome-ePaper-Display-with-800x480-Pixels-p-5788.html), bare panel, $36.99 US warehouse, with a separate [DESPI-C02](https://buy-lcd.com/products/development-kit-connection-adapter-board-for-eaper-display-demo-kit) at $8.50. Not confirmed with the same driver class |
| Display tail extension (spare) | 1 + 1 | [Adafruit 4524](https://www.adafruit.com/product/4524) adapter with [Molex 0151660255](https://www.digikey.com/en/products/result?keywords=151660255) cable | $0.95 + $2.53 | Adafruit in stock; Molex 1,361 at DigiKey | Buy it as insurance. The CAD leaves 5.2 mm of the 24 mm tail to spare, on an assumed adapter height and connector side. 24-pin, 0.5 mm; the 4524 needs a same-side cable, which the Molex one is (101.6 mm) | [Molex 0151660259](https://www.digikey.com/en/products/result?keywords=151660259), 152.4 mm, $2.70 |
| Display supply capacitors | 1 + 1 | Generic 470 µF low-ESR (6.3 V or higher) and 100 nF | Not priced | n/a | Across 3.3 V and ground at the adapter. The display library's notes warn that 7.5 in panels are unreliable when fed straight from a 3.3 V board pin | None |

## Sign power

| Item | Qty | Chosen part | Price seen | Stock seen | Key facts | Alternate |
|---|---|---|---|---|---|---|
| Charger with power path | 1 | [Adafruit 4755](https://www.adafruit.com/product/4755), bq24074 | $14.95 | In stock (DigiKey 870) | 38.1 x 33.0 mm. USB-C and DC jack inputs, 1.5 A by jumper, load output never above 4.4 V. Height not published: the CAD allows 8.0 mm, so plan to remove the DC jack if it is taller | None found with USB-C, power path and 1.5 A together |
| USB-C inlet at the bottom wall | 1 | [Adafruit 4090](https://www.adafruit.com/product/4090) | $2.95 | In stock | 20.4 x 14.2 x 5.0 mm, CC resistors fitted. Power only: it carries no data lines to the XIAO | [Adafruit 6050](https://www.adafruit.com/product/6050), 3.3 mm tall, $2.95 (the wall opening would move) |
| Cells | 2 | [Jauch LP906090JH with PCM and wires](https://www.digikey.ca/en/products/detail/jauch-america/LP906090JH-PCM-2-WIRES-70MM/22468689), DigiKey Marketplace | CAD $46.46 each on digikey.ca. No USD price seen | 66 | 6 Ah each, 12 Ah as a pair. 92.0 x 60.5 x 9.9 mm, protection board fitted, bare wire leads. No air shipping. Charge-current rating not found | See "Cells" below |
| Cell fuses | 2 | [Bourns MF-R300](https://www.digikey.com/en/products/detail/bourns-inc/MF-R300/259975) resettable fuse | $0.60 each | 42,358 | One in each cell's positive lead, before the two cells join. 3 A hold, 6 A trip. Through-hole, 18.3 mm tall: lay it flat in the wiring and sleeve it | None |
| Battery and load leads | 2 | Generic JST-PH 2-pin plug with wire leads | Not priced | n/a | For the charger's battery and load sockets. Check polarity against the board's markings before plugging in | None |
| Status-line resistors | 2 | Generic 2.2 k | Not priced | n/a | One in series with each charger status line to the XIAO. The value must stay low: see the build guide | None |

**Cells.** The prototype bay takes a cell up to 60.5 mm wide and up to 11 mm thick; the cells stand free beside the centre tray, so there are no pockets to resize.

- **Chosen: Jauch LP906090JH (2 x 6 Ah).** It has a distributor listing and a published size. The US [digikey.com listing](https://www.digikey.com/en/products/detail/jauch-quartz/LP906090JH-PCM-2-WIRES-70MM/13540171) says "no longer available", so availability outside Canada is uncertain.
- **Also fits: a generic "1160100" cell (10 Ah, up to 60.5 x 103 x 11 mm).** I checked this size in the prototype CAD and it clears everything. The only sources found are unverified Amazon sellers with no datasheet: [B0FBRGNCJF](https://www.amazon.com/dp/B0FBRGNCJF), [B0GQLB111B](https://www.amazon.com/dp/B0GQLB111B), [B0GVBHW56K](https://www.amazon.com/dp/B0GVBHW56K) (2-pack). Not priced.
- **Does not fit:** [Soldered 333290](https://soldered.com/product/li-ion-battery-10000mah-3-7v/) (12.05 mm thick, out of stock) and Adafruit's 10 Ah pack (18.7 mm thick).
- **Battery life scales with capacity.** 12 Ah is 60% of the 20 Ah in the product spec, so expect roughly 3 weeks per charge where the spec's table says 5.

## Sign light

| Item | Qty | Chosen part | Price seen | Stock seen | Key facts | Alternate |
|---|---|---|---|---|---|---|
| Light strip | 1 m | [Superlightingled WS2812C-2020-200W4](https://www.superlightingled.com/super-thin-4mm-ws2812c-2020-pixel-rgb-led-strip-1m-200-leds-p-5801.html), DC5V option | $12.98 per 1 m | "Various options in stock" | 4 mm wide, 200 LEDs/m, cut at every LED. The frame takes 656 mm, 131 LEDs (from the prototype CAD). 5 mA per colour, accepts 3.3 V data, 1 µA standing current on the current datasheet | [BTF-LIGHTING 5 mm WS2812B-2020, 160/m](https://www.btf-lighting.com/products/ws2812b-5mm-ultra-narrow-led-strip-160leds-5v), $13.99, "Only 18 left"; too wide to stand in the 4 mm space without trimming the cavity floor |
| Comparison strip for the mock-up | 1 m | [BTF-LIGHTING FCOB 5 mm, 160 px/m](https://www.btf-lighting.com/products/fcob-rgb-addressable-led-strip-dc5v-160pixels) | $8.00 per 1 m | "Only 120 left" | Continuous phosphor line, 5 mm wide, 2.3 mm thick. No electrical data found for its controller chip | [Amazon B0CNXKSWD7](https://www.amazon.com/dp/B0CNXKSWD7), $13.99 |
| Strip supply switch | 1 | [Pololu 2810](https://www.pololu.com/product/2810), Mini MOSFET Slide Switch LV | $4.49 | "Rationed", no count | 15.2 x 15.2 x 2.5 mm. ON pin, on above about 1 V. Lets the firmware cut the strip's supply when the light is off | [Pololu 2808](https://www.pololu.com/product/2808), $4.95, 15.2 x 17.8 mm, about 0.01 µA off |
| Data-line resistor | 1 | Generic 330 ohm | Not priced | n/a | In series with the strip's data line, at the XIAO end | None |

## Selector electronics

| Item | Qty | Chosen part | Price seen | Stock seen | Key facts | Alternate |
|---|---|---|---|---|---|---|
| Microcontroller board | 1 (one of the 3 above) | Seeed XIAO nRF52840 | See above | See above | Plugs into the Round Display's sockets. Solder its header pins first | See above |
| Display and carrier | 1 | [Seeed Round Display for XIAO, SKU 104030087](https://www.digikey.com/en/products/detail/seeed-technology-co-ltd/104030087/18724505) | $18.00 | 91 at DigiKey | 240 x 240 round touch display. Board 39 mm, cover glass 43.0 mm. Display and touch module 3.05 mm thick. Height with a XIAO plugged in is not published (CAD assumes 8.5 below the board) | None chosen. [Waveshare 24155](https://www.waveshare.com/1.28inch-touch-lcd.htm), $18.99, different touch chip and a cable connection |
| Hall latches | 2 (buy 4) | [TI DRV5011ADLPG](https://www.digikey.com/en/products/detail/texas-instruments/DRV5011ADLPG/11625531) | $0.91 each | 1,819 | TO-92, 2.5 to 5.5 V, push-pull output, switches at about 2 mT | [DRV5013ADQLPG](https://www.digikey.com/en/products/detail/texas-instruments/DRV5013ADQLPG/5031901), $1.10, open drain |
| Light strip | 1 m | [Superlightingled SK6812-4020SIDE-144W4](https://www.superlightingled.com/5-volts-4mm-super-slim-sk6812-144-rgb-side-fire-led-strip-p-6943.html), side-emitting | $17.98 per 1 m | "Various options in stock" | 4 mm wide, 144 LEDs/m, cut at every LED. The ring takes 159 mm, 22 LEDs. Needs its supply dropped by one diode so that 3.3 V data is read reliably | [Adafruit 3634](https://www.adafruit.com/product/3634), 120 LEDs/m, $34.95; listed 10 mm wide in its sleeve |
| Strip supply diode | 1 | Generic 1 A silicon diode (1N4001 class) | Not priced | n/a | In series with the strip's 5 V supply | None |
| Inlet diode | 1 | Generic 1 A Schottky diode (1N5817 class) | Not priced | n/a | Between the base inlet and the XIAO's 5V pin, so the two USB sockets cannot back-feed each other | None |
| Data-line resistor | 1 | Generic 330 ohm | Not priced | n/a | In series with the strip's data line | None |
| USB-C inlet in the base | 1 | [Adafruit 4090](https://www.adafruit.com/product/4090) | $2.95 | In stock | The prototype selector is USB powered through this inlet. Power only | [Pololu 2585](https://www.pololu.com/product/2585), $4.95 (snippet), 20.3 x 15.2 mm |

The prototype selector has no battery. The Round Display has a small charger and battery socket, and [Adafruit 4236](https://www.adafruit.com/product/4236) (420 mAh, $6.95) is the candidate cell for a later battery version.

## Selector knob mechanics

| Item | Qty | Chosen part | Price seen | Stock seen | Key facts | Alternate |
|---|---|---|---|---|---|---|
| Bearing | 1 | [VXB 6810-2RS](https://vxb.com/products/6810-2rs-bearing-50x65x7-sealed) | $24.99 (the page also shows $34.99 with the labels swapped) | Not stated | 50 x 65 x 7 mm, sealed | [McMaster 4668K273](https://www.mcmaster.com/products/bearings/bearing-trade-number~6810-2rs/), not priced |
| Magnets | 24 (buy 100: minimum order value EUR 20) | [supermagnete S-03-02-N](https://www.supermagnete.de/eng/disc-magnets-neodymium/disc-magnet-3mm-2mm_S-03-02-N) | EUR 21.00 per 100 (EUR 0.21 each from 60), incl. VAT | About 373,160 pieces | 3 mm diameter x 2 mm, N48, magnetised through the 2 mm length. They press into 24 pockets printed in the ring, poles alternating | [The Magnet Baron](https://themagnetbaron.com/products/100pcs-3mm-x-2mm-1-8-x-1-16-disc-magnets), N52, $15.99 per 100 |
| Detent ball plungers | 2 | Misumi BPK4, light load ([2014 catalogue page](https://uk.misumi-ec.com/pdf/fa/2014/P1_1765-1766_F24_EN.pdf)) | Not priced | Unconfirmed | Coarse M4, 6 mm long, 2.5 mm ball, 1.1 to 3.7 N. Part number unconfirmed on a live page | Standard M4 x 9 plunger, 4 to 10 N: [McMaster 85015A46](https://www.mcmaster.com/products/plungers/thread-size~m4-1/), not priced, or [TE-CO 64001](https://catalog.te-co.com/item/metric-ball-plungers/ball-plungers-metric---ss-body--ss-ball/64001), $14.08 list. Stiff for a light printed knob: fit one, not two |

## Parts to make

Files are in `mechanical/out/proto/`. Sizes are from the prototype CAD. Printed masses are for solid parts, so real prints will be lighter.

| Part | File | Process and material | Size (mm) | Notes |
|---|---|---|---|---|
| Sign frame | `stl/sign-frame.stl` | Print, black | 209 x 144 x 21.5 | Front face down. The 0.8 mm web behind the display needs support or a service print |
| Sign rear cover | `stl/sign-rear_cover.stl` | Print, black | 204.6 x 139.6 x 2.8 | A 2.0 mm plate with four low pads. Outer face down. Has the four mounting keyholes |
| Sign cavity floor | `stl/sign-cavity_floor.stl` (or `dxf/`) | Print, white, or cut from 0.8 mm white sheet | 204.6 x 139.6 x 0.8 | Closes the back of the light cavity |
| Sign tray | `stl/sign-tray.stl` | Print, any colour | 46 x 139.2 x 11.9 | Carries the boards. Plate down |
| Window | `dxf/sign-window.dxf` | Laser cut, [2.0 mm clear acrylic](https://www.ponoko.com/materials/clear-acrylic) | 185.6 x 120.6 | Quote needed; Ponoko states "from $50 for just 1". Add anti-glare film ([NuShield](https://www.nushield.com/) or [Photodon](https://www.photodon.com/c/anti-glare-screen-protectors.html), not priced) |
| Diffuser ring | `dxf/sign-diffuser.dxf` | Laser cut, [3.0 mm opal acrylic](https://www.ponoko.com/materials/opal-acrylic) | 201.8 x 136.8, ring 6.3 wide | Quote needed. Alternative: [SendCutSend White 2447, 3.0 mm](https://sendcutsend.com/materials/acrylic/) |
| Chassis plate | `dxf/sign-chassis.dxf` | Laser cut, [5052 aluminium, 0.063 in](https://sendcutsend.com/materials/5052-aluminum/) | 185 x 120 x 1.6 | Quote needed, 2 to 4 days. Alternative: [OSH Cut](https://www.oshcut.com/materials) |
| Selector foot | `stl/selector-foot.stl` | Print, black | 76 diameter x 2 | Flat |
| Selector stator | `stl/selector-stator.stl` | Print, black | 76 diameter x 16.6 | Base down. Tap two holes M4 |
| Selector ring | `stl/selector-ring.stl` | Print, black | 80 diameter x 22.6 | Top face down. The bearing seat and magnet pockets are the fits to check |
| Selector cup | `stl/selector-cup.stl` | Print, white | 53 diameter x 13.4 | Floor down |
| Selector bezel | `stl/selector-bezel.stl` | Print, natural or translucent | 52.8 diameter x 3.8 | Top face down |

Without a laser cutter, the diffuser ring and chassis plate can be printed instead from `stl/alt-sign-diffuser.stl` and `stl/alt-sign-chassis.stl` (untested). The window has to be clear sheet.

A print service is an option for the frame and ring if a desktop printer struggles: [Protolabs MJF, PA 12 black](https://www.protolabs.com/services/3d-printing/multi-jet-fusion/) publishes a 0.5 mm minimum wall, while [JLC3DP](https://jlc3dp.com/3d-printing/multi-jet-fusion) asks for 2.0 mm at this size and is likely to flag the 0.8 mm web. No fabrication price was seen for any service.

## Fasteners and consumables

| Item | Qty | Chosen part | Price seen | Notes |
|---|---|---|---|---|
| M2.5 heat-set inserts | 6 | [Ruthex RX-M2.5x5.7](https://www.3djake.com/ruthex/threaded-insert-m25-70-pieces), 4.6 mm outside, 5.7 mm long | $8.15 per 70, excl. VAT; 59 in stock | Sign rear cover. The prototype bosses have 4.0 mm holes, 6.5 deep, for this insert. The hole size is my figure, not Ruthex's: check their data before printing |
| M2.5 x 6 countersunk screws | 6 | [McMaster 93395A174](https://www.mcmaster.com/product/93395A174/) | Not priced | Sign rear cover |
| M2 x 6 screws | 10 | [McMaster 91292A831](https://www.mcmaster.com/product/91292A831/), socket head | Not priced | Sign chassis clamps (4), selector cup (3), selector foot (3). They cut their own thread in printed pilot holes |
| Washers, 6 mm outside | 4 | [McMaster 98269A121](https://www.mcmaster.com/product/98269A121/) | Not priced | Under the four chassis clamp screws |
| Foam sheet, 0.8 mm, adhesive backed | 1 | [Zoro ZUSA-MCP-95](https://www.zoro.com/zoro-select-foam-sheet-microcellular-12-in-w-12-in-l-132-in-thick-black-zusa-mcp-95/i/G3502899/) | $11.15 (snippet) | Behind the display panel |
| Stretch-release adhesive strips | 1 pack | [iFixit IF145-458-1](https://www.ifixit.com/products/stretch-release-battery-adhesive) | $3.99 | Hold the cells to the chassis, removably |
| Black vinyl | 1 roll | [Oracal 651 black](https://www.target.com/p/oracal-651-black-permanent-vinyl-roll-12-x-15-feet/-/A-91467821) | $11.99 (snippet) | Mask on the rear border of the window |
| Matte white spray paint, or white tape | 1 | [Krylon Fusion matte white](https://www.zoro.com/short-cuts-krylon-fusion-all-in-one-matte-white-paintprimer-spray-paint-12-oz-k02764007/i/G306601168/) | $8.65 (snippet) | Inside of the sign's light cavity. The frame prints black and the light needs white walls |
| Double-sided foam tape, 1 mm | 1 roll | Generic | Not priced | Under each board on the tray, and the tray posts to the chassis |
| Thin double-sided tape or clear glue | 1 | Generic | Not priced | Window, diffuser, cavity floor and strip into the frame; bezel onto the cup |
| Epoxy or cyanoacrylate | 1 | Generic | Not priced | Bearing into the ring, magnets into their pockets |
| Stick-on rubber feet, 2 mm or taller | 4 | Generic | Not priced | Selector base. They must stand taller than the foot's screw heads |
| Ballast | about 100 g | Generic adhesive wheel weights or steel washers | Not priced | Inside the selector base, so the knob can be turned with one finger |
| #6 or M3.5 pan-head screws | 4 | Generic, to suit the door or wall | Not priced | The sign hangs on these through its keyholes. Head 7 mm across or less |
| Hook-up wire, heat-shrink, Kapton tape, solder | As needed | Generic | Not priced | Use 24 AWG or heavier for the battery and strip supply |

## Tools assumed

A 3D printer (or a print service), a fine-tip soldering iron with an insert tip, an M4 tap, a multimeter with a microamp range, calipers, small drivers, a bench 5 V supply or USB charger, two USB-C cables, and a computer with Chrome or Edge for the web app.

## Check before ordering

**Measure when the stage 1 parts arrive, before printing the housings.** The prototype CAD assumes these unpublished sizes; each is one number at the top of `mechanical/cad/proto.py`:

- XIAO nRF52840 height (assumed 4.5 mm).
- DESPI-C02 height with its header removed (assumed 4.0 mm), and which side of the board its connector contacts are on.
- Adafruit 4755 height (assumed 8.0 mm with the DC jack removed if needed).
- Adafruit 4090 board thickness (assumed 1.6 mm) and how far the socket overhangs the board edge.
- WS2812C strip thickness over the LEDs (assumed 1.3 mm) and side-emitting strip thickness (assumed 2.25 mm).
- Round Display: board thickness (assumed 1.6 mm), display diameter under the glass (assumed 38 mm), and height from the board down to the bottom of a plugged-in XIAO (assumed 8.5 mm).

**Unconfirmed in the research**

- Good Display stock count; the DESPI-C02's switch position for this panel.
- Whether the strip is the current WS2812C revision (1 µA standing current) or the older one (up to 0.5 mA per LED). Measure it with the LEDs dark.
- Whether either strip survives its bend: about 9 mm radius at the sign's corners, and a 25 mm radius ring in the selector. No vendor gives a figure.
- Jauch cell: USD price, availability outside Canada, charge-current rating. Keep the charger at its 1 A default until the rating is confirmed.
- Round Display: the touch interrupt's polarity, and its sleep current.
- Hall sensors: the field at the sensor is modelled (74 mT against a 3.8 mT worst-case threshold), not measured. Confirm switching on the bench: one magnet should flip a sensor from 8 mm away or more.
- Misumi plunger part numbers and forces come from a 2014 catalogue page.
- All McMaster-Carr prices and stock, every "snippet" figure, and every Amazon listing.
- Laser-cut and print-service prices: none was seen.

## Sources

Every link in this file comes from the research notes in `research/`, which also list the pages that could not be opened.

- Boards and display: <https://www.digikey.com/en/products/detail/seeed-technology-co-ltd/102010448/16652893>, <https://www.seeedstudio.com/Seeed-XIAO-BLE-nRF52840-p-5201.html>, <https://buyepaper.com/products/gdey075t7>, <https://www.seeedstudio.com/7-5-Monochrome-ePaper-Display-with-800x480-Pixels-p-5788.html>, <https://buy-lcd.com/products/development-kit-connection-adapter-board-for-eaper-display-demo-kit>, <https://www.digikey.com/en/products/detail/seeed-technology-co-ltd/104030087/18724505>, <https://www.waveshare.com/1.28inch-touch-lcd.htm>
- Display tail extension: <https://www.adafruit.com/product/4524>, <https://www.digikey.com/en/products/result?keywords=151660255>, <https://www.digikey.com/en/products/result?keywords=151660259>
- Power: <https://www.adafruit.com/product/4755>, <https://www.adafruit.com/product/4090>, <https://www.adafruit.com/product/6050>, <https://www.pololu.com/product/2585>, <https://www.digikey.com/en/products/detail/bourns-inc/MF-R300/259975>, <https://www.adafruit.com/product/4236>
- Cells: <https://www.digikey.ca/en/products/detail/jauch-america/LP906090JH-PCM-2-WIRES-70MM/22468689>, <https://www.digikey.com/en/products/detail/jauch-quartz/LP906090JH-PCM-2-WIRES-70MM/13540171>, <https://www.amazon.com/dp/B0FBRGNCJF>, <https://www.amazon.com/dp/B0GQLB111B>, <https://www.amazon.com/dp/B0GVBHW56K>, <https://soldered.com/product/li-ion-battery-10000mah-3-7v/>
- Light strips and switch: <https://www.superlightingled.com/super-thin-4mm-ws2812c-2020-pixel-rgb-led-strip-1m-200-leds-p-5801.html>, <https://www.btf-lighting.com/products/ws2812b-5mm-ultra-narrow-led-strip-160leds-5v>, <https://www.btf-lighting.com/products/fcob-rgb-addressable-led-strip-dc5v-160pixels>, <https://www.amazon.com/dp/B0CNXKSWD7>, <https://www.superlightingled.com/5-volts-4mm-super-slim-sk6812-144-rgb-side-fire-led-strip-p-6943.html>, <https://www.adafruit.com/product/3634>, <https://www.pololu.com/product/2810>, <https://www.pololu.com/product/2808>
- Hall latches: <https://www.digikey.com/en/products/detail/texas-instruments/DRV5011ADLPG/11625531>, <https://www.digikey.com/en/products/detail/texas-instruments/DRV5013ADQLPG/5031901>
- Knob mechanics: <https://vxb.com/products/6810-2rs-bearing-50x65x7-sealed>, <https://www.mcmaster.com/products/bearings/bearing-trade-number~6810-2rs/>, <https://www.supermagnete.de/eng/disc-magnets-neodymium/disc-magnet-3mm-2mm_S-03-02-N>, <https://themagnetbaron.com/products/100pcs-3mm-x-2mm-1-8-x-1-16-disc-magnets>, <https://uk.misumi-ec.com/pdf/fa/2014/P1_1765-1766_F24_EN.pdf>, <https://www.mcmaster.com/products/plungers/thread-size~m4-1/>, <https://catalog.te-co.com/item/metric-ball-plungers/ball-plungers-metric---ss-body--ss-ball/64001>
- Printing and cutting: <https://www.protolabs.com/services/3d-printing/multi-jet-fusion/>, <https://jlc3dp.com/3d-printing/multi-jet-fusion>, <https://www.ponoko.com/materials/clear-acrylic>, <https://www.ponoko.com/materials/opal-acrylic>, <https://sendcutsend.com/materials/acrylic/>, <https://sendcutsend.com/materials/5052-aluminum/>, <https://www.oshcut.com/materials>, <https://www.canalplastic.com/products/2447-white-translucent-acrylic-sheet>, <https://www.nushield.com/>, <https://www.photodon.com/c/anti-glare-screen-protectors.html>
- Hardware and consumables: <https://www.3djake.com/ruthex/threaded-insert-m25-70-pieces>, <https://www.mcmaster.com/product/93395A174/>, <https://www.mcmaster.com/product/91292A831/>, <https://www.mcmaster.com/product/98269A121/>, <https://www.zoro.com/zoro-select-foam-sheet-microcellular-12-in-w-12-in-l-132-in-thick-black-zusa-mcp-95/i/G3502899/>, <https://www.ifixit.com/products/stretch-release-battery-adhesive>, <https://www.target.com/p/oracal-651-black-permanent-vinyl-roll-12-x-15-feet/-/A-91467821>, <https://www.zoro.com/short-cuts-krylon-fusion-all-in-one-matte-white-paintprimer-spray-paint-12-oz-k02764007/i/G306601168/>
