<!-- Research notes gathered by an automated web search on 10 Dec 2026. Prices and stock are as seen that day; items marked UNCONFIRMED were not verified on a vendor page. -->

# Parts sourcing report (10 Dec 2026)

**Headline:** no reputable, US-stocked 10 Ah single pouch cell fits a 60 x 110 x 12 mm pocket with margin. Every "60 mm" cell I found is specified up to 60.5 mm wide, and the one datasheet-backed 1260110 (Soldered 333290) is out of stock, EU-based and not shippable by air. Nothing was bought and no forms were submitted.

Amazon, eBay, Newegg, Mouser, BatterySpace, Ufine and analog.com blocked page fetches. Anything from those is marked "snippet only" (search-result text, not a page I read). Non-USD prices are as shown on the page, not converted.

## 1. Li-polymer cells

| Vendor / name / SKU | Price | Stock | Capacity | Stated dims T x W x L (tolerance) | PCM / leads | Max continuous discharge | Datasheet | Fits 60 x 110 x 12 (13.0 bay)? |
|---|---|---|---|---|---|---|---|---|
| Soldered "Li-Po Battery 10000mAh 3.7V 1260110 JST", SKU 333290 | €23.95 | "Currently out of stock… New stock is expected in approximately 6 weeks" | 10000 mAh min, 10020 typ | Battery max 12.05 x 60.5 x 110.5 mm; bare cell max 12.0 x 60.0 x 110.0 | PCM (S8261G3J + 2x 8205A, overcurrent 2 to 5 A); 100 ±3 mm 24 AWG leads, PH2.0-2P | 2 A standard, 3 A max | Yes (dated Nov 2026) | Marginal. Worst case is 0.5 mm over in width and length. Datasheet allows thickness growth ≤10% after 300 cycles (about 1.2 mm), more than the 0.8 mm allowance. |
| LiPol Battery LP1260100 | No price on site (quote form) | Not stated | 10000 min, 10050 typ | 12.0 ±0.3 x 60 ±0.5 x 101 ±1.0 | PCM (overcurrent 4 to 4.5 A), 10k NTC, 24 AWG, JST PHR-3 | 3 A (charge 1 A standard, 2 A max) | Yes (drawing FD_5424_10, hosted on a third-party site) | Length yes (9 mm spare). Width up to 60.5, thickness up to 12.3. |
| Electrokit "Battery LiPo 3.7V 10000mAh - JST-PH", 41037114 | 359 SEK incl. VAT | "Out of stock" | 10000 mAh | 100 x 60 x 11 mm (no tolerance) | PCM; 50 mm cable, JST-PH | "1C (10000 mA)" max, 0.5C standard | None linked | Yes on thickness and length; width nominal 60, no margin. |
| Hizashi (Tindie) "10000mah Lithium Polymer Battery Pack" 1160100 | $19.99 | Seller "taking a break" (not purchasable) | 10000 mAh | 11 x 60 x 100 (no tolerance) | "with protection"; leads not stated | Not stated | None | Same as above. |
| Dongguan YDL 1160100 (manufacturer spec only; reseller unknown) | n/a | n/a | 10000 min, 10100 typ | Pack max 10 x 60.5 x 103; cell 10.8 mm after 300 cycles | PCM, PH2.0-2, 50 ±3 mm 24 AWG | 3 A (5 A peak) | Yes | Reference for generic 1160100: thickness and length fit, width up to 60.5. |
| Amazon 1260110 listings: AKZYTUE B0FR9CSMP3, ETWOWUP B0H9H5CTGT, MakWill B0F2ZRBDTG, Liter energy B0H3PGPPYM, unbranded B0C2PY492N | UNCONFIRMED | UNCONFIRMED | 10000 mAh claimed | Snippet only: ETWOWUP "60*12*110mm", MakWill 110 x 60 x 12 | PH2.0, protection claimed | "1C" claimed (ETWOWUP) | None | Nominally exact size, no tolerance given. |
| Amazon 1160100 listings: AKZYTUE B0FBRGNCJF, KOOAQQ B0GQLB111B, THORPOWER 2-pack B0GVBHW56K | UNCONFIRMED | UNCONFIRMED | 10000 mAh claimed | Snippet only: about 11 x 60 x 100 to 102 | PH2.0, protection board claimed | "1C" claimed | None | Nominally yes, with depth margin. |
| Ampul.eu "Li-Pol battery 8000mAh, 3.7V, 126090", AM3431 | €12.83 excl. VAT | "In stock" | 8000 mAh | 90 x 60 x 12 (no tolerance) | "Integrated protection chip"; leads not stated | "1C" | "Product sheet: PDF" (not opened) | Yes on length; thickness nominal 12. Gives 16 Ah total. |
| Jauch LP906090JH+PCM+2 WIRES 70MM (DigiKey Marketplace 5194-LP906090JH+PCM+2WIRES70MM-ND) | CAD $46.46 (digikey.ca) | 66 | 6 Ah | 92.0 x 60.5 x 9.9 mm | PCM, wire leads | "Discharge Rate 1.2A" | Yes (jauch.com) | Yes on thickness and length; only 12 Ah total. |
| Adafruit 5035 "Lithium Ion Battery - 3.7V 10050mAh (10 Ah)" | $29.95 | 41 at Adafruit; 779 at DigiKey | 10050 typ, 9500 min | 66.6 x 55.3 x 18.7 mm | PCM, JST-PH | 3 A | Yes | No: 18.7 mm thick. |
| SparkFun PRT-13856 "Lithium Ion Battery - 6Ah" | $48.44 | In stock | 6000 mAh ("3 cell pack") | Not on page | Protection circuit, JST-PH | Not stated | Referenced | Not a 10 Ah pouch; dimensions unconfirmed. |

Checked and ruled out:
- **LiPol LP9960115** (9.9 x 60 x 116) is too long; **LP1066121** (10 x 66 x 122) is too wide and too long.
- **PowerStream** lists nothing above 4000 mAh.
- **BatterySpace PL-9059156-1C** (10 Ah) is too long by its part code (snippet only).
- **Jauch** tops out at 6 Ah. I found no 8 to 10 Ah single pouch cell from Renata, PKCELL, Cellevia, EEMB or Dantona (Dantona's 10.2 Ah part is a 3-cell 18650 pack).
- No listings found for 1055110 or 9060100.

Pocket sizes the alternatives would need (my arithmetic from the stated maxima):
- **1260110 with PCM:** about 61.5 x 112 mm, and at least 13.5 mm deep (12.05 mm + 10% growth = 13.26 mm).
- **1160100:** about 61.5 x 105 mm; the existing 13.0 mm depth is fine.

Two things to check before ordering the Soldered cell:
- **Revision:** Soldered's docs page still lists SKU 333290 as 100 x 60 x 11 mm, while the product page and November 2026 datasheet say 1260110. Confirm which one ships.
- **Polarity:** the datasheet lists the lead as "PH2.0-2P, reversed", and Soldered's docs warn the wiring is opposite to some JST batteries.

## 2. USB-C chargers with power path

| Board | Price | Stock | Charge current (default / max / how set) | Input | Power path | Dimensions | Battery connector |
|---|---|---|---|---|---|---|---|
| Adafruit 4755, bq24074 | $14.95 | In stock (DigiKey 870) | 1000 mA / 1.5 A / cut the 1A jumper and solder the 0.5A or 1.5A jumper | USB-C plus 2.1 mm DC jack | Yes; load output never above 4.4 V | 38.1 x 33.0 mm (from Adafruit's Eagle board file; not on the product page). Height not stated; has an SMT DC barrel jack. | JST-PH 2-pin (BATT and LOAD) |
| Adafruit 6091, bq25185 | $6.95 | Out of stock | 0.5 A / 1 A / cut IS jumper, solder back jumper | USB-C (5.1k CC) plus 5 to 18 V pads | Yes; load ≤4.5 V | 32.0 x 26.3 x 7.2 mm | JST-PH |
| SparkFun Battery Babysitter PRT-13777 (BQ24075 + BQ27441) | $23.95 | In stock, "Only 2 left" | 100 mA, 500 mA or 1.5 A by DIP switch | Micro-USB (not USB-C) | Yes | Not stated | Not stated |
| SparkFun LiPo Charger Plus PRT-15217 | $11.75 | In stock | 1 A max | USB-C | Not mentioned | Not stated | 2-pin JST |
| DFRobot DFR0446, MP2636 | $8.00 | Not shown | Max 2.5 A; default and setting not stated | 4.5 to 6.0 V; connector type not stated | Yes; also 5 V / 2.5 A boost | 35 x 30 mm | "battery port" (type not stated) |
| DFRobot DFR0668, TP4056X | $5.90 | Not shown | 50 mA / 500 mA / solder pads | USB-C | Not described | 16.5 x 28 mm | Not stated |
| Pimoroni LiPo Amigo Pro, PIM611 | Not shown | Pre-order / "Notify me" | 200 mA / 500 mA / solder bridge | USB-C | DEVICE output runs from the battery only | 36 x 23 x 7 mm | JST-PH |
| Generic IP2312 module | ₹65 (makerbazar, India); 65 EGP, out of stock (makerselectronics); $12.54 to $15.53 on Newegg (snippet only) | Varies | 3 A default; set by a resistor on the ICHG pin (Injoinic datasheet: 3 A max) | USB-C, 4.5 to 5.5 V | No: the datasheet describes a buck charger only | 34.5 x 15 mm (makerbazar); 31 x 15 mm (snippet) | Not stated; no battery protection listed |

Only the Adafruit 4755 meets USB-C, power path and 1.5 A together, and it fits a 48 mm bay in plan. At 1.5 A a 20 Ah pack needs roughly 13 hours or more (my arithmetic).

## 3. USB-C receptacle breakouts

| Board | Price | Stock | Dimensions | CC resistors |
|---|---|---|---|---|
| Adafruit 4090, horizontal | $2.95 | In stock | 20.4 x 14.2 x 5.0 mm | Two 5.1k fitted |
| Adafruit 6050, sunken | $2.95 | In stock | 20.4 x 14.7 x 3.3 mm | Two 5.1k fitted |
| Adafruit 5993, vertical | $2.95 | In stock | 30.5 x 15.2 x 11.1 mm | Two 5.1k fitted |
| Adafruit 5978 | $2.95 | In stock | 24.1 x 14.3 x 3.1 mm | One 5.1k on CC1. This is a plug (male), not a receptacle. |
| SparkFun BOB-15100, horizontal | $4.95 | In stock | 22.1 x 14 x 4.9 mm | CC1/CC2 broken out; resistors not stated |
| Pololu 2585 (usb07a) | $4.95 | "Status: Active", no count | 0.8 x 0.55 in (0.8 x 0.6 in with connector) | 5.11k on CC1 and CC2 fitted |

All break out VBUS, GND, D+, D- and CC; the Adafruit and Pololu boards also break out SBU.

## 4. Load switches

No Adafruit TPS22918 or AP22652 breakout, and no SparkFun TPS22918 breakout, turned up in searches.

| Part | Price | Stock | Dimensions | On-resistance | On-state / off-state current | Control |
|---|---|---|---|---|---|---|
| Pololu 2808, Mini Pushbutton Power Switch LV | $4.95 | "Rationed (Active and Preferred)" | 0.6 x 0.7 x 0.12 in | 16 mΩ max at 4.5 V, 26 mΩ at 1.8 V | About 210 µA/V on (indicator LED); about 0.01 µA off | ON / OFF / CTRL pins, high above 1 V; 2.2 to 16 V recommended |
| Pololu 2810, Mini MOSFET Slide Switch LV | $4.49 | "Rationed (Active and Preferred)" | 0.6 x 0.6 x 0.1 in | Same figures | About 210 µA/V on; off-state not stated | ON pin, on above about 1 V |
| SparkFun Qwiic Power Switch PRT-26784 | $8.62 | In stock (only 3 left) | 25.4 x 25.4 mm | 52 mΩ typ (DMG2305UX P-FET) | Switch current not stated | I2C (PCA9536, 0x41) |
| Adafruit 5648, MOSFET Driver | $3.95 | In stock | 25.4 x 17.7 x 7.2 mm | 70 mΩ (AO3406) | Not stated | 3 to 20 V logic; low-side; 1.5 A continuous |
| TI TPS22917EVM (DigiKey 296-49289-ND) | $36.67 | 0 in stock, 12-week lead | Not listed | 80 mΩ typ at 5 V | 0.5 µA on, 10 nA off (typ) | Active-high ON; 1 to 5.5 V, 2 A |
| TI TPS22918 (bare SOT-23-6, no breakout) | From $0.66 (snippet only) | UNCONFIRMED | 2.9 x 2.8 mm | 52 mΩ at 5 V, 53 mΩ at 3.3 V | 8.3 µA on at 3.3 V; 0.5 µA shutdown (typ) | 1 V or higher GPIO; 1 to 5.5 V, 2 A |

The Pololu on-resistance and current figures come from a comparison table that flattened when fetched; attributing them to the LV versions is my reading.

## 5. Fuel gauges (no sense resistor)

| Board | Price | Stock | Dimensions | Supply current |
|---|---|---|---|---|
| Adafruit 5580, MAX17048 | $5.95 | In stock | 25.7 x 20.3 x 7.2 mm | Not on the product page. Chip: 23 µA active (40 max), 3 µA hibernate (snippet only; one datasheet copy says 4 µA). |
| Adafruit 4712, LC709203F | $6.95 | In stock | 25.4 x 20.3 x 7.1 mm | Not stated |
| SparkFun TOL-20680, MAX17043 | $13.95 | In stock | 0.40 x 0.95 in (snippet only) | Not stated |

Both Adafruit boards have two JST-PH ports and STEMMA QT. Adafruit's guide says the MAX17048 is powered from the battery and will not answer I2C without one.

## 6. Protection

Every cell with a spec sheet above (Soldered, LiPol, Electrokit, Jauch, Adafruit, YDL) includes a PCM, so a separate board is only needed for a bare cell.

| Part | Price | Stock | Key specs |
|---|---|---|---|
| Soldered 333049, 1S protection (DW01) | €1.90 at Welectron; $2.83 at Soldered (snippet only) | Welectron out of stock; DigiKey lists it obsolete | 22 x 22 mm, JST; current rating not stated anywhere I could read, so 3 A is unconfirmed |
| BatterySpace 1S PCM, "3A limit" and "5A limit" | UNCONFIRMED | UNCONFIRMED | Pages blocked |
| Bourns MF-R300 resettable fuse (DigiKey MF-R300-ND) | $0.60 | 42,358 | 3 A hold, 6 A trip, 30 V, 40 A max; 20 mΩ min initial, 80 mΩ max post-trip; 10.8 s to trip; 12.0 x 3.0 mm, 18.3 mm tall, through-hole |
| Littelfuse 0FHM0002ZXJ inline blade holder (DigiKey) | $14.51 | 4,432 | 30 A, 32 V, wire leads, takes "Miniature (ATM)" blade fuses |
| Littelfuse 0297005.WXNV, MINI blade 5 A 32 V | UNCONFIRMED | UNCONFIRMED | Interrupt rating 1000 A (snippet only) |

## Recommended picks

1. **Cells:** widen the pocket to about 61.5 x 112 x 13.5 mm and use the Soldered 333290, the only 1260110 with a full current datasheet. If the housing cannot change, a 1160100 cell fits the depth and length with margin but still needs width clearance, and I found no reputable in-stock US source for it.
2. **Fallback available from a distributor now:** Jauch LP906090JH from DigiKey Marketplace, 2 x 6 Ah = 12 Ah.
3. **Charger:** Adafruit 4755 with the 1.5 A jumper. Measure the DC jack height against the 9 mm limit first, or plan to remove it.
4. **USB-C at the wall:** Adafruit 6050 (3.3 mm tall) or 4090, wired to the charger's VBUS and ground; both have CC resistors fitted.
5. **LED load switch:** Pololu 2808 has the lowest listed off-state current (about 0.01 µA). Its indicator LED draws about 0.8 mA at 3.7 V when on, which is small against a 100 to 300 mA load.
6. **Fuel gauge:** Adafruit 5580 (MAX17048): cheapest, in stock, voltage-based so no sense resistor.
7. **Fusing:** one Bourns MF-R300 per cell, before the parallel join. Its 40 A maximum is below what a bare 10 Ah cell could deliver in a dead short, so it supplements the PCMs rather than replacing them; a 5 A MINI blade fuse has the higher interrupt rating if space allows.

## UNCONFIRMED

- All Amazon prices, stock and specs (pages returned 503).
- USD price for Soldered 333290, and whether Soldered can deliver to the US at all. A snippet showed $28.22 and 123 in stock at an earlier date.
- Mouser 392-333290 price and stock (snippet shows "Shipping Restricted", "New Product").
- Which cell revision of Soldered 333290 ships (11 x 60 x 100 or 1260110).
- LiPol LP1260100 price, minimum order and availability.
- Adafruit 4755 component height.
- DFR0446 input connector type and default charge current.
- IP2312 module battery connection type and exact board size.
- SparkFun BOB-15100 CC resistors; SparkFun Babysitter and Charger Plus board dimensions.
- Pololu 2810 off-state current; Pololu stock counts.
- MAX17048 hibernate current (3 or 4 µA).
- Soldered 333049 current rating; BatterySpace PCM and cell details.
- Jauch LP906090JH USD price, and what its "1.2A discharge rate" means.
- Ampul 126090 leads, PCM thresholds and datasheet.
- TPS22918 chip and Littelfuse 0297005.WXNV price and stock on DigiKey.

## Lithium shipping restrictions seen

- **DigiKey** (Adafruit 5035, Jauch): "This product contains Lithium. Air shipments of this product are unavailable at this time."
- **SparkFun** PRT-13856: "not available to ship to Alaska or Hawaii"; no express or international shipping; non-returnable.
- **Adafruit:** "The shipping options shown at checkout may be limited if your order contains batteries."
- **Soldered (Croatia):** "classified as dangerous goods… air shipping is not available for this product"; ground or courier only; the US is not mentioned.
- **Electrokit:** "Nordics and EU shipping available" only.
- **Ampul.eu:** the delivery country list does not include the United States.
- **PowerStream:** "Allow time for ocean freight from China for large quantities of lithium containing cells."

## URLs relied on

Cells:
- https://www.adafruit.com/product/5035
- https://www.digikey.com/en/products/detail/adafruit-industries-llc/5035/14625568
- https://soldered.com/product/li-ion-battery-10000mah-3-7v/
- https://cms.soldered.com/products/333290/documents/soldered-datasheet/333290_soldered-datasheet_9a6faa.pdf
- https://docs.soldered.com/li-ion-battery/hardware/
- https://www.mouser.ca/c/power/batteries/battery-packs?pg=9 (snippet only)
- https://imos.org.au/wp-content/uploads/2025/02/Deck-unit-datasheet.pdf (LiPol LP1260100 drawing)
- https://www.lipolbattery.com/LiPo-Battery-10000mAh.html
- https://www.electrokit.com/en/battery-lipo-3.7v-10000mah-jst-ph
- https://www.tindie.com/products/hizashi_llc/10000mah-lithium-polymer-battery-pack/
- https://cdn.shopify.com/s/files/1/0560/8613/4937/files/1160100_10000mAh.pdf
- https://ampul.eu/en/battery/4079-li-pol-battery-8000mah-37v-126090
- https://www.digikey.ca/en/products/detail/jauch-america/LP906090JH-PCM-2-WIRES-70MM/22468689
- https://www.digikey.com/en/products/detail/jauch-quartz/LP906090JH-PCM-2-WIRES-70MM/13540171 ("no longer available")
- https://www.sparkfun.com/products/13856
- https://www.powerstream.com/li-pol.htm
- https://www.batteryspace.com/polymer-li-ion-cell-3-7v-10ah-9059156-1c-37wh-10a-rate---ul-listed-un38-3-passed-dgr.aspx (snippet only)
- https://pt.aliexpress.com/s/wiki-ssr/article/1260100
- https://www.adafruit.com/shipping
- Amazon (snippet only): https://www.amazon.com/dp/B0FR9CSMP3, https://www.amazon.com/dp/B0H9H5CTGT, https://www.amazon.com/dp/B0F2ZRBDTG, https://www.amazon.com/dp/B0H3PGPPYM, https://www.amazon.com/dp/B0C2PY492N, https://www.amazon.com/dp/B0FBRGNCJF, https://www.amazon.com/dp/B0GQLB111B, https://www.amazon.com/dp/B0GVBHW56K

Chargers:
- https://www.adafruit.com/product/4755
- https://learn.adafruit.com/adafruit-bq24074-universal-usb-dc-solar-charger-breakout/pinouts
- https://github.com/adafruit/Adafruit-BQ24074-PCB (board outline from Adafruit_BQ24074.brd)
- https://www.digikey.com/en/products/detail/adafruit-industries-llc/4755/13231325
- https://www.adafruit.com/product/6091
- https://www.sparkfun.com/sparkfun-battery-babysitter-lipo-battery-manager.html
- https://www.sparkfun.com/sparkfun-lipo-charger-plus.html
- https://dfrobot.com/product-1613.html
- https://dfrobot.com/product-2068.html
- https://shop.pimoroni.com/products/lipo-amigo
- https://makerbazar.in/products/type-3-type-c-usb-3a-polymer-ternary-li-ion-lithium-quick-fast-charging-board-ip2312-cc-cv-mode-5v-to-4-2v
- https://makerselectronics.com/product/lithium-battery-charger-module-ip2312/
- https://cdn.hackaday.io/files/1948608336890240/2312%20ENG.pdf (IP2312 datasheet, machine-translated)
- https://www.newegg.com/p/2S7-090G-01KH1 (snippet only)

USB-C breakouts:
- https://www.adafruit.com/product/4090
- https://www.adafruit.com/product/6050
- https://www.adafruit.com/product/5993
- https://www.adafruit.com/product/5978
- https://www.sparkfun.com/products/15100
- https://www.pololu.com/product/2585

Load switches:
- https://www.pololu.com/product/2808
- https://www.pololu.com/product/2810
- https://www.sparkfun.com/sparkfun-qwiic-power-switch.html
- https://www.adafruit.com/product/5648
- https://www.digikey.com/en/products/detail/texas-instruments/TPS22917EVM/8567425
- https://www.ti.com/product/TPS22917
- https://www.ti.com/product/TPS22918

Fuel gauges:
- https://www.adafruit.com/product/5580
- https://learn.adafruit.com/adafruit-max17048-lipoly-liion-fuel-gauge-and-battery-monitor
- https://www.adafruit.com/products/4712
- https://www.sparkfun.com/sparkfun-lipo-fuel-gauge.html
- https://www.analog.com/en/products/max17048.html (snippet only)

Protection:
- https://docs.soldered.com/battery-protection/overview/
- https://mm.digikey.com/Volume0/opasdata/d220001/medias/docus/5858/333049%201S%20Li-ion%20battery%20protection%20datasheet.pdf
- https://www.digikey.com/en/products/detail/soldered-electronics/333049/21720471
- https://welectron.com/Soldered-333049-1S-Li-Ion-battery-protection
- https://www.digikey.com/en/products/detail/bourns-inc/MF-R300/259975
- https://www.digikey.com/en/products/detail/littelfuse-inc/0FHM0002ZXJ/2004061
- https://www.batteryspace.com/Protection-Circuit-Module-PCB-for-1S-3.6/3.7V-Li-Ion-Battery-5A-limit.aspx (blocked)

