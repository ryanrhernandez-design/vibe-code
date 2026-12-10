# Stage 1 order sheet

**Status: nothing is in any cart and nothing has been ordered.** This sheet was written from a cloud session that cannot reach a browser on your computer. It lists exactly what to put in each cart, so the orders can be filled in a few minutes by hand, or by Claude in Chrome using the prompt at the end.

- **Six orders, USD $141.16 plus EUR 21.00** at prices seen on 10 December 2026, before shipping and tax.
- **Optional extras on the DigiKey order: $4.68.**
- **Shipping is the unknown.** Six small parcels, two of them probably from China and one from Germany. No shipping cost was shown on any page.
- **Assumption:** US delivery. I do not know where you are; if it is not the US, the DigiKey site and the magnet source change.

Prices and stock were read by an automated fetch, and some page text was summarised, not read verbatim. Check each cart against this sheet before paying.

## 1. DigiKey

| Qty | Part | DigiKey part number | Each | Line | Stock seen |
|---|---|---|---|---|---|
| 3 | [Seeed XIAO nRF52840, 102010448](https://www.digikey.com/en/products/detail/seeed-technology-co-ltd/102010448/16652893) | 1597-102010448-ND | $10.38 | $31.14 | 1,346 |
| 1 | [Seeed Round Display for XIAO, 104030087](https://www.digikey.com/en/products/detail/seeed-technology-co-ltd/104030087/18724505) | 1597-104030087-ND | $18.00 | $18.00 | 91 |
| 4 | [TI DRV5011ADLPG Hall latch](https://www.digikey.com/en/products/detail/texas-instruments/DRV5011ADLPG/11625531) | 296-DRV5011ADLPG-ND | $0.91 | $3.64 | 1,819 |
| | **Required subtotal** | | | **$52.78** | |

Optional, on the same order:

| Qty | Part | DigiKey part number | Each | Line | Why |
|---|---|---|---|---|---|
| 1 | [Adafruit 4524 FPC adapter](https://www.digikey.com/en/products/result?keywords=adafruit+4524) | 1528-4524-ND | $0.95 | $0.95 | Display tail extension, in case the adapter's connector faces the wrong way |
| 1 | [Molex 0151660255 cable](https://www.digikey.com/en/products/result?keywords=151660255) | WM11316-ND | $2.53 | $2.53 | Goes with the adapter above |
| 1 | [Panasonic EEU-FR1A471](https://www.digikey.com/en/products/result?keywords=EEU-FR1A471), 470 µF 10 V | Not shown | $0.71 | $0.71 | Display supply capacitor. Stock not shown: check |
| 1 | [Vishay K104K15X7RF5TL2](https://www.digikey.com/en/products/result?keywords=K104K15X7RF5TL2), 0.1 µF | BC1084CT-ND | $0.29 | $0.29 | Display supply capacitor |
| 2 | [Stackpole CF14JT330R](https://www.digikey.com/en/products/result?keywords=CF14JT330R), 330 Ω | Not shown | $0.10 | $0.20 | Strip data-line resistors. Stock not shown: check |
| | **Optional subtotal** | | | **$4.68** | |

Skip the capacitors and resistors if you have them in a drawer. Do not use the "Sense" version of the XIAO.

To fill the cart quickly, DigiKey's cart has a bulk-add box. I have not tested this paste list:

```
3, 1597-102010448-ND
1, 1597-104030087-ND
4, 296-DRV5011ADLPG-ND
1, 1528-4524-ND
1, WM11316-ND
1, BC1084CT-ND
1, EEU-FR1A471
2, CF14JT330R
```

## 2. Good Display shop: e-paper panel with adapter

| Qty | Part | Select | Price | Notes |
|---|---|---|---|---|
| 1 | [GDEY075T7, 7.5 in e-paper](https://buyepaper.com/products/gdey075t7) | The variant **with DESPI-C02** | $41.42 list | The link redirects to buy-lcd.com. A discount may show: the bare panel was 15% off when seen |

Not the bare panel, and not the "DESPI-L" adapter. The stock counter reads 0 until a variant is picked.

## 3. Superlightingled: two LED strips

| Qty | Part | Select | Price |
|---|---|---|---|
| 1 | [WS2812C 2020 strip, 4 mm, 200 LEDs/m](https://www.superlightingled.com/super-thin-4mm-ws2812c-2020-pixel-rgb-led-strip-1m-200-leds-p-5801.html) | Input voltage **DC5V**. Length 3.28 ft (1 m). Waterproof rating **Non-Waterproof IP20 - Adhesive Back** | $12.98 |
| 1 | [SK6812 side-fire strip, 4 mm, 144 LEDs/m](https://www.superlightingled.com/5-volts-4mm-super-slim-sk6812-144-rgb-side-fire-led-strip-p-6943.html) | Length 3.28 ft (1 m). Waterproof rating **Non-Waterproof IP20 - Adhesive Back** | $17.98 |
| | **Subtotal** | | **$30.96** |

The DC12V option on the first strip costs $4 more and is wrong for this build. Shipping below their $299 free-shipping threshold was not shown; they ship by DHL or UPS.

## 4. BTF-LIGHTING: comparison strip

| Qty | Part | Select | Price |
|---|---|---|---|
| 1 | [FCOB RGB IC strip, 160 pixels/m, DC5V, 5 mm](https://www.btf-lighting.com/products/fcob-rgb-addressable-led-strip-dc5v-160pixels) | Length **1M** (SKU FCOB1M5V160LRGBICW30) | $8.00 |

Direct add-to-cart link, untested: `https://www.btf-lighting.com/cart/add?id=47596042453218&quantity=1`

## 5. Canal Plastics: opal acrylic for the light mock-up

| Qty | Part | Select | Price |
|---|---|---|---|
| 1 | [White translucent acrylic 2447](https://www.canalplastic.com/products/2447-white-translucent-acrylic-sheet) | Dimensions **12" x 12"**, thickness **1/8" (3.0 mm)** | $8.00 |

Direct add-to-cart link, untested: `https://www.canalplastic.com/cart/add?id=32920753998&quantity=1`

The 6" x 12" piece at $4.25 is enough for the mock-up alone. The 12" x 12" piece also leaves room to hand-cut a full diffuser ring later.

## 6. Magnets

| Qty | Part | Price | Notes |
|---|---|---|---|
| 5 packs (100 pieces) | [supermagnete S-03-02-N](https://www.supermagnete.de/eng/disc-magnets-neodymium/disc-magnet-3mm-2mm_S-03-02-N), 3 × 2 mm disc, N48 | EUR 21.00 (EUR 0.21 each from 60 pieces) | 374,160 in stock |

- **Why 100 and not 24:** the shop has a minimum order value of EUR 20, which I missed in the parts list. Two packs (EUR 9.60) would not check out.
- **Shipping to the US** from this German shop was not shown. If it is high, the US alternative is [The Magnet Baron, 100 pieces, N52](https://themagnetbaron.com/products/100pcs-3mm-x-2mm-1-8-x-1-16-disc-magnets) at $15.99, but its page showed both "Sold out" and "Add to cart" when seen.
- **Size matters:** the ring's pockets are made for a true 3.0 × 2.0 mm magnet. A 1/8 × 1/16 in magnet (3.18 × 1.59 mm) will not fit.

## Not on this sheet

- **Matte white paint** for the mock-up channel: only needed if the test channel is not printed in white.
- **Hook-up wire and USB-C cables:** assumed on hand.
- **Everything in stage 2:** cells, charger, bearing, plungers, laser-cut parts, hardware. Order those after the stage 1 boards have been measured.

## Before paying, in each cart

1. Quantities and options match this sheet.
2. The DigiKey XIAO line reads 102010448, not the Sense board.
3. The display line includes the DESPI-C02 adapter.
4. Both Superlightingled strips are the IP20, 1 m, 5 V versions.
5. Shipping cost is acceptable for the order's size.

## Prompt for Claude in Chrome

Paste this into Claude in Chrome on the work computer, in the Chrome profile you buy from, with this file open or attached:

```
Fill six shopping carts for me from the attached order sheet. Do not place
any order.

For each numbered section of the sheet:
1. Open the product link in a new tab.
2. Select exactly the options the sheet names and set the quantity.
3. Add it to the cart.
4. Leave the cart page open in its tab.

Rules:
- Never click a button that submits or pays for an order, and never enter
  or confirm payment or address details.
- If a product, option or price differs from the sheet, or an item is out
  of stock, do not substitute: leave it out and tell me.
- If a site asks me to sign in, stop on that site and tell me.
- Include the "Optional" DigiKey rows.

When all six carts are filled, give me one table: vendor, items in the
cart, cart subtotal, shipping cost if the cart shows one, and anything
that differed from the sheet.
```
