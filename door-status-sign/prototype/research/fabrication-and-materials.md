<!-- Research notes gathered by an automated web search on 10 Dec 2026. Prices and stock are as seen that day; items marked UNCONFIRMED were not verified on a vendor page. -->

# Sourcing report: Device A (wall sign) and Device B (desk knob)

Research date 10 Dec 2026. Nothing was bought, quoted or submitted.

**How to read this:** "page" means I saw it on the fetched vendor page. "snippet" means it came only from a search-result summary and is not page-verified. McMaster-Carr product pages loaded but showed the price as a placeholder, so every McMaster price is UNCONFIRMED. These sites refused automated fetches (HTTP 403) and I did not work around that: Craftcloud, Sculpteo, TAP Plastics, Zoro, Home Depot, Bolt Depot, Photodon, Curbell, Acme Plastics, Edmund Optics, Dick Blick, Online Metals.

**Four findings that affect the design:**
- **Thin walls:** JLC3DP's guideline asks for 2.0 mm walls on MJF/SLS parts of 100 to 200 mm, so the 0.8 mm features on the 209 mm housing are below it. Protolabs and Xometry publish a 0.5 mm minimum.
- **Knurl pitch:** JLCCNC states straight and diamond knurling in 0.8 and 1.0 mm pitch only. The 0.6 mm pitch was not confirmed at any vendor.
- **Inserts:** Branded M2.5 heat-set inserts (Ruthex, McMaster) are larger than the 3.2 to 3.6 mm outside diameter in the brief. The only match found is a generic M2.5 x 4 x 3.5 mm insert.
- **Matte window:** No laser-cutting service lists 2.0 mm matte or non-glare acrylic. The window needs either anti-glare film on 2.0 mm clear, or a thickness change.

## 1. 3D printing services (black housing)

| Vendor | Process and material (page) | Min wall guidance | Black dye / bead blast | Instant quote | Price / lead time | URL |
|---|---|---|---|---|---|---|
| JLC3DP | MJF PA12-HP, PA11-HP, PA12S-HP, PAC-HP | 1.0 mm recommended; guideline table rises to 1.5 mm at 50 mm and 2.0 mm at 100 to 200 mm part size (MJF and SLS) | Not mentioned on pages fetched | Yes | No list price; "from 2 days" | https://jlc3dp.com/3d-printing/multi-jet-fusion , https://jlc3dp.com/help/article/3D-Printing-Design-Guideline |
| JLC3DP | SLA: Black Resin, JLC Black Resin, Imagine Black Resin, others | 0.8 mm recommended; table 0.5 mm (5 mm part) to 2.0 mm (200 mm part) | Painting not mentioned | Yes | No list price; "from 2 days" | https://jlc3dp.com/3d-printing/stereolithography |
| PCBWay | MJF HP-PA-12 and PA12 40% GF; SLS PA12; 16 SLA resins incl. UTR-8100 transparent; SLM AlSi10Mg | Not given | Not listed for 3D prints | Yes | No list price; "from 2" (unit not stated) | https://www.pcbway.com/rapid-prototyping/3d-printing/ |
| Xometry | MJF Nylon 12, Nylon 12 White (dyeable), Smooth, glass-filled; SLS; SLA | Min feature 0.5 mm, 1.0 mm recommended | Dyeing and vapor smoothing offered; black and bead blast not named | Yes | Quote only; "as little as one day" | https://www.xometry.com/capabilities/3d-printing-service/hp-multi-jet-fusion/ , https://www.xometry.com/capabilities/3d-printing-service/3d-printing-nylon |
| Protolabs | MJF PA 12 Black, PA 12 40% GF Black | 0.5 mm (0.020 in) | Yes: standard finish is bead blast then dyed black; vapor smoothing optional | Yes | Quote only; "as fast as one day" | https://www.protolabs.com/services/3d-printing/multi-jet-fusion/ |
| Protolabs | SLA ABS-Like Black (Accura 7820) | Normal resolution: 0.254 mm wall | Custom paint available | Yes | Quote only; "as fast as 1 day" | https://www.protolabs.com/services/3d-printing/stereolithography/ |
| Shapeways (relaunched Dec 2024 by its original founders) | MJF Nylon PA12, PA12 glass beads; SLS PA12; SLA Somos WaterShed Black | UNCONFIRMED (material page not reached) | UNCONFIRMED; spray painting and vapor smoothing are listed capabilities | UNCONFIRMED | UNCONFIRMED | https://www.shapeways.com/materials |
| Sculpteo | MJF PA12 (page blocked) | snippet: 0.8 mm minimum, 2 mm advised for rigidity | snippet: grey is the undyed option | UNCONFIRMED | UNCONFIRMED | https://www.sculpteo.com/en/materials/jet-fusion-material/jet-fusion-solid-black-plastic/ |
| Craftcloud | Marketplace (page blocked) | UNCONFIRMED | snippet: PA12 dyed black offered | snippet: instant price comparison on upload, no service fee | UNCONFIRMED | https://craftcloud3d.com/en/material-guide/hp-mjf-nylon-pa12 |

## 2. CNC machining (knob ring and base, bead blast and anodise)

| Vendor | Instant quote | Knurling | Bead blast and anodise | Anodise colours (page) | Lead time | URL |
|---|---|---|---|---|---|---|
| JLCCNC | Not stated ("Request a Quote" / "Order Now") | Yes: straight and diamond, 0.8 and 1.0 mm pitch only | Both, and the combination | "Black, red, and gold are most common"; grey not confirmed | As fast as 3 days | https://jlccnc.com/cnc-machining , https://jlccnc.com/blog/knurling-cnc |
| PCBWay | Yes for standard materials | Listed as a turning operation; no pitch given | "Bead blast + Anodized color"; #120 grit | Type II: clear, black, red, gold; bead blast + anodise: "black, clear, or any RAL code or Pantone number" | "As fast as 2 day" | https://www.pcbway.com/rapid-prototyping/cnc-machining/CNC-Turning.html |
| Xometry | Yes | Not listed; their knurling article does not tie it to the service | Bead blast; Type II and III | "Clear, black, red, and gold" most common | Standard 3 to 7 business days | https://www.xometry.com/capabilities/cnc-machining-service/ |
| Protolabs | Yes (seconds to hours) | snippet: by request through Protolabs Network, not in the instant quote | Light bead blast; Type II and III | Black, blue, clear, gold, red (no grey) | As fast as 1 to 4 days | https://www.protolabs.com/services/cnc-machining/post-processing/ |
| Fictiv | Yes | Not mentioned | Media blasting; Type II, III | Clear, black, grey, red, blue, gold | Aluminium milling as fast as 3 days | https://www.fictiv.com/cnc-machining-service |

Dark grey anodise is offered by name only at Fictiv ("grey") and by RAL/Pantone callout at PCBWay.

Cheaper first-prototype routes:
- **Metal printing:** PCBWay lists SLM AlSi10Mg. Protolabs lists DMLS AlSi10Mg with a 0.762 mm minimum feature and "7 days or less". JLC3DP's metal menu shows only 316L and titanium.
- **Nylon printing:** MJF PA12 dyed black from any vendor in table 1 works as a form and fit check, without the knurl feel or the mass.

## 3. Laser cutting

| Material needed | SendCutSend | Ponoko | OSH Cut | Xometry |
|---|---|---|---|---|
| Clear acrylic 2.0 mm | No: clear in 1.6, 3.0, 4.5, 5.4 mm and thicker | Yes: 1.0, 1.5, 2.0, 3.0 mm and thicker | No acrylic | Clear 2.54 to 6.45 mm only |
| Opal / white translucent 3 mm | White 2447, 3.0 mm | Opal acrylic 3.0 mm, 50% transmission at 3 mm | No | Opaque white only |
| Matte / non-glare acrylic | Not listed | Clear Matte (one side matte), 3.0 mm; no 2.0 mm | No | Glossy unless specified |
| Black acrylic 1.5 mm | Black 2025 in 3.0 mm only | Yes, 1.5 mm | No | Opaque 2.2 to 3.4 mm |
| Aluminium 5052, 1.5 and 2.0 mm | 5052 H32 0.063 in (1.60 mm) and 0.080 in (2.03 mm) | 6061-T6 only (1.6, 2.0 mm) | 5052 H32 0.063 and 0.080 in | 5052 H32 listed (snippet) |
| Stainless 1.2 mm | 304 at 0.048 in (1.22 mm) | 430 at 1.22 mm; no 304 | 304 at 0.048 in | UNCONFIRMED |
| Minimum part / feature | Acrylic: min part 4.75 x 9.5 mm, tolerance ±0.009 in, holes at least 50% of thickness. 5052: min part 6.35 x 9.5 mm, ±0.005 in | Min overall part 6.0 mm, min feature 1.0 mm, kerf 0.2 mm | UNCONFIRMED | Kerf under 0.010 in; "no minimums" |
| Quote and lead time | Instant; 2 to 4 days; free US shipping over $39 | Instant; "from $50 for just 1"; same-day turnaround claim | Instant | Instant |

- **Ring width:** the 6.5 mm ring clears every published minimum (Ponoko 1.0 mm feature, SendCutSend 4.75 mm part).
- **SendCutSend limits on 5052:** countersinking is listed for 0.125 in and thicker only; tapping from 0.063 in. Hardware insertion covers PEM nuts, studs and standoffs, with no keyhole or shoulder types.
- **OSH Cut:** hardware insertion is listed for 0.063 in 5052 but not 0.080 in.
- **Tape:** SendCutSend also laser-cuts 3M VHB 5952 (0.045 in) to shape, minimum part 1 x 1 in, 2 to 4 days.

URLs: https://sendcutsend.com/materials/ , https://sendcutsend.com/materials/acrylic/ , https://sendcutsend.com/materials/5052-aluminum/ , https://sendcutsend.com/guidelines/laser-cutting/ , https://sendcutsend.com/services/hardware/ , https://sendcutsend.com/materials/3m-vhb/ , https://www.ponoko.com/materials , https://www.ponoko.com/materials/clear-acrylic , https://www.ponoko.com/materials/opal-acrylic , https://www.ponoko.com/materials/clear-matte-acrylic , https://www.ponoko.com/materials/black-acrylic , https://www.ponoko.com/laser-cutting/acrylic , https://www.oshcut.com/materials , https://www.xometry.com/capabilities/sheet-cutting/acrylic-laser-cutting-service/

## 4. Sheet materials to buy directly

| Item | Vendor and product | Thickness / size | Price seen | Stock / lead | URL |
|---|---|---|---|---|---|
| Opal white | Canal Plastics, White Translucent Acrylic Sheet 2447 (cast, 45% transmission at 1/8 in) | 1/8 in (3.0 mm); pre-cut 6 x 12 in upward; custom cut | "$4.25" starting price, size not stated | "Stock items ship in 1-2 days" | https://www.canalplastic.com/products/2447-white-translucent-acrylic-sheet |
| Frosted diffuser | Canal Plastics, Frosted Satin Ice (Acrylite Satinice 0D010 DF, frosted both sides, 86% transmission at 1/8 in) | 1/16, 1/8, 1/4 in | "$5.69" starting price | Ships in 1-2 days | https://www.canalplastic.com/products/0d010-df-frosted-satin-ice-acrylic-sheet |
| Satinice white | TAP Plastics (snippet: up to 59% transmission, matte both sides) | UNCONFIRMED | UNCONFIRMED (blocked) | UNCONFIRMED | https://tapplastics.com/satinice_white |
| Opal 2447 | Zoro, Falken Design white high-translucent, 12 x 36 x 1/8 in | 1/8 in | $20.95 (snippet) | UNCONFIRMED | https://www.zoro.com/falken-design-white-high-translucent-acrylic-sheet-12in-x-36in-x-18in-light-diffusion-led-displays-ac-white-2447-18-1236/i/G222577974 |
| Optix LD | Curbell, OPTIX LD MAX 2406 white | 0.125 x 51 x 100 in | $149.02 (snippet) | UNCONFIRMED | https://www.curbellplastics.com/product/w01-00848/ |
| Non-glare acrylic | ePlastics, Non-Glare Heavy Matte PATTCLR0-060NG24X48 | 0.060 in (1.5 mm), 24 x 48 in | $69.29 | Not shown | https://www.eplastics.com/sheets/acrylic-plexiglass/textures-non-glare |
| P95 matte | ePlastics, Clear P95 Medium Matte PATTCLR0-125P9524X48 | 0.125 in, 24 x 48 in | $60.09 | Not shown | same page |
| Non-glare 2 mm | Zoro / Professional Plastics non-glare extruded 0.080 in | 12 x 12 in; 24 x 48 in | $69.99; $85.45 (snippets) | UNCONFIRMED | https://www.zoro.com/professional-plastics-clear-non-glare-extruded-acrylic-film-masked-sheet-0080-thick-12-sacrng080cef-12x12/i/G900906973 |
| Non-glare cast | Delvie's Plastics | 1/16 and 1/8 in | $8.30 | Sold out | https://www.delviesplastics.com/p/Non-Glare-Acrylic-Sheet.html |
| Black 1.5 mm | ePlastics, Black 2025 | 0.060 in, 24 x 48 in | $34.76 | Not shown | https://www.eplastics.com/sheets/acrylic-plexiglass/black-white |
| Anti-glare film | NuShield Triple A (matte); custom sizes by contact only | — | UNCONFIRMED | UNCONFIRMED | https://www.nushield.com/ |
| Anti-glare film | Photodon MXH (snippet: 25% anti-glare, custom cutting reported by forum users) | — | UNCONFIRMED (blocked) | UNCONFIRMED | https://www.photodon.com/c/anti-glare-screen-protectors.html |

## 5. Hardware

| Item | Vendor, part | Spec seen | Price | Stock | URL |
|---|---|---|---|---|---|
| M2.5 insert, closest to brief | VXB, Bulk M2.5 Brass Threaded Inserts kit | M2.5 x 4 x 3.5 and M2.5 x 2.5 x 3.5 (page does not define the order), 220 pcs | Page inconsistent: $49.93 regular, $80.00 "sale" | 5 to 10 business days processing | https://vxb.com/products/bulk-m25-brass-threaded-inserts-for-plastic-heat-s |
| M2.5 insert | Ruthex RX-M2.5x5.7 at 3DJake | 4.6 mm outside diameter, 5.7 mm long: too large and too long | $8.15 / 70 excl. VAT (ruthex.de €8.99) | 59 in stock | https://www.3djake.com/ruthex/threaded-insert-m25-70-pieces , https://www.ruthex.de/en/products/ruthex-gewindeeinsatz-m2-5-70-stuck-rx-m2-5x5-7-messing-gewindebuchsen |
| M2.5 insert | CNC Kitchen via Prusa, "Heat Set Inserts M2,5 standard 100 pcs" | Dimensions not in page text (snippet: M2.5 x 4.0 mm) | $11.99 / 100 | In stock, 4 to 7 business days preparation | https://www.prusa3d.com/product/heat-set-inserts-m2-5-standard-100-pcs/ |
| M2.5 insert | McMaster 94180A321, brass tapered heat-set | 3.4 mm installed length, max hole 0.152 in (3.86 mm), pack 100 | UNCONFIRMED | UNCONFIRMED | https://www.mcmaster.com/product/94180A321/ |
| M2.5 x 6 countersunk | McMaster 93395A174 | 316 stainless, hex drive, 5 mm head, 90 degrees, pack 25; not black | UNCONFIRMED | UNCONFIRMED | https://www.mcmaster.com/product/93395A174/ |
| M2.5 x 6 countersunk, black | Zoro black-oxide 18-8 Phillips flat (snippet) | Pack of 7,000 only | $197.99 / 7,000 (snippet) | UNCONFIRMED | https://www.zoro.com/zoro-select-m25-045-x-6-mm-phillips-flat-machine-screw-black-oxide-18-8-stainless-steel-7000-pk-m256mpf188b/i/G2586033 |
| M2 x 6 | McMaster 91292A831 (socket head, 18-8, pack 100); 92010A003 (Phillips flat, 18-8, pack 100) | Head 3.8 mm on both | UNCONFIRMED | UNCONFIRMED | https://www.mcmaster.com/product/91292A831/ , https://www.mcmaster.com/product/92010A003/ |
| Thread-forming, about 2.2 x 6 | McMaster 90485A421 | M2.2 x 6, flat head 3.8 mm, 18-8, pack 100 | UNCONFIRMED | UNCONFIRMED | https://www.mcmaster.com/product/90485A421/ |
| Thread-forming, pan head | Fastener Superstore 532345, M2.2 x 6 PT style, zinc steel | Carton of 5,000 minimum | $119.85 / carton | Not listed | https://www.fastenersuperstore.com/products/532345/thread-forming-screws |
| Shoulder stud, closest standard | McMaster 90270A651, slotted 18-8 precision shoulder screw | 4 mm shoulder x 4 mm long, M3 x 0.5 x 4 mm thread, 6 mm head, 3 mm head height; sold each | UNCONFIRMED | UNCONFIRMED | https://www.mcmaster.com/product/90270A651/ |
| M3 washer, 6 mm outside diameter | McMaster 98269A121 (black-oxide 18-8); 98690A110 (316) | 3.2 x 6.0 mm, 0.5 to 0.6 mm and 0.4 to 0.6 mm thick, pack 100 | UNCONFIRMED | UNCONFIRMED | https://www.mcmaster.com/product/98269A121/ , https://www.mcmaster.com/product/98690A110/ |

- **Shoulder studs:** no stock part with a 3.5 mm neck and 6.5 mm head was found. The McMaster screw above is 4 mm / 6 mm; a snippet mentions a zinc-plated DIN 923 M3 version with a 7 mm head. PEM keyhole standoffs have a neck of about 2.5 mm (snippet).
- **Zoro insert alternative (snippet):** TH-M25-SV-PK100, M2.5, 9/64 in long, 0.159 in diameter, $9.99 / 100.

## 6. Consumables

| Item | Vendor and product | Spec | Price | Stock / lead | URL |
|---|---|---|---|---|---|
| Thin black polyurethane foam, 0.3 / 0.5 mm | Stockwell Elastomerics, PORON 4701 / 4790 | Stocked from 0.012 in (0.30 mm) to 0.500 in; black standard; 3M 467 / 9485 adhesive backings laminated | Quote | UNCONFIRMED | https://www.stockwell.com/poron-foam-cellular-urethane/ |
| Foam fallback | Zoro ZUSA-MCP-95, Poron adhesive-back 12 x 12 in | 1/32 in (0.8 mm), thicker than needed | $11.15 (snippet) | UNCONFIRMED | https://www.zoro.com/zoro-select-foam-sheet-microcellular-12-in-w-12-in-l-132-in-thick-black-zusa-mcp-95/i/G3502899/ |
| Stretch-release strips | iFixit, Stretch Release Battery Adhesive (IF145-458-1) | Trim to fit; strip count not stated | $3.99 | Ready to ship, same day by 4 pm Eastern | https://www.ifixit.com/products/stretch-release-battery-adhesive |
| Stretch-release strips | Uline S-26011, 3M 17023 Command Refill Strips, Large | 8 strips, 3-5/8 x 3/4 x 1/20 in, 5 lb | $5.55 / pack, minimum 6 packs | In stock, ships today | https://www.uline.com/Product/Detail/S-26011/3M-Command/3M-17023-Command-Refill-Strips-Large |
| VHB tape | Uline, 3M 5952 | 1/2 in x 36 yd (S-11931); 1 in x 36 yd (S-11933) | $133; $224 per roll | Page title says in stock | https://www.uline.com/BL_6060/3M-5952-VHB-Acrylic-Foam-Tape |
| VHB, small roll | Walmart / Newegg, 3M 5952 1 in x 15 ft | — | $32.99 (snippet) | UNCONFIRMED | https://www.walmart.com/ip/3M-5952-VHB-Tape-1in-x-15ft/9864556278 |
| VHB, cut to shape | SendCutSend, 3M VHB 5952 | 0.045 in, min 1 x 1 in | Instant quote | 2 to 4 days | https://sendcutsend.com/materials/3m-vhb/ |
| Matte white paint for plastic | Krylon Fusion All-In-One Matte White, 12 oz (K02764007) | Bonds to plastic without primer (snippet) | $8.65 at Zoro (snippet) | UNCONFIRMED | https://www.zoro.com/short-cuts-krylon-fusion-all-in-one-matte-white-paintprimer-spray-paint-12-oz-k02764007/i/G306601168/ |
| White reflective film | Edmund Optics Optopolymer adhesive sheet, 20 x 30 cm, 0.5 mm | — | $176 (snippet) | UNCONFIRMED | https://www.edmundoptics.com/f/optopolymerr-diffuse-reflecting-film/39915/ |
| Silicone sheet 0.8 mm, black | Zoro / Rubber-Cal, black 1/32 in x 12 x 12 in, 50A, no adhesive | — | $9.99 (snippet) | UNCONFIRMED | https://zoro.com/rubber-cal-silicone-sheet-50a-smooth-finish-no-backing-0032-thick-x-12-width-x-12-length-black-36-005b-032/i/G3215205 |
| Silicone, adhesive-back | McMaster 86915K22 | Clear, 0.02 in, 12 x 12 in, 40A: not black, thinner | $44.05 (page) | UNCONFIRMED | https://www.mcmaster.com/product/86915K22/ |
| Retaining compound | Ellsworth, Henkel Loctite 609, 10 mL (135511) | — | $19.67 | In stock, ships in 1 to 2 business days | https://www.ellsworth.com/products/adhesives/anaerobic/henkel-loctite-609-retaining-compound-green-10-ml-bottle/ |
| Loctite 641, 10 mL | Hisco $40.53 (0 on hand, minimum 10); Newegg $38.69 (snippets) | — | UNCONFIRMED | UNCONFIRMED | https://www.hisco.com/Product/233546-30769 |
| Black masking vinyl | Oracal 651 black, 12 in x 15 ft, at Target | — | $11.99 (snippet) | UNCONFIRMED | https://www.target.com/p/oracal-651-black-permanent-vinyl-roll-12-x-15-feet/-/A-91467821 |

## Recommended route per fabricated part

**Device A**
- **Housing frame and rear cover:** Protolabs MJF PA 12 Black. It is the only vendor whose page confirms bead blast plus black dye as standard and a 0.5 mm minimum wall. Use JLC3DP or PCBWay MJF as the budget quote, but expect the 0.8 mm features to be flagged; thicken them to 1.0 mm or more where possible. JLC3DP SLA black resin (0.8 mm wall) is the fallback for fine detail.
- **Clear window, 2.0 mm:** Ponoko 2.0 mm clear acrylic, laser cut. Add anti-glare film to the front (NuShield or Photodon, both unpriced) and mask the rear border with black Oracal 651 or paint. If the thickness can change, ePlastics 0.060 in non-glare is the nearest true matte sheet.
- **Opal ring:** Ponoko Opal 3.0 mm (50% transmission), or SendCutSend White 2447 3.0 mm. Both are within the 2.5 to 3.0 mm target and clear the minimum-feature limits.
- **Chassis plate, 1.5 mm:** SendCutSend or OSH Cut 5052 H32 0.063 in. Countersinks for the M2.5 screws are not offered at this thickness by SendCutSend, so do them by hand or elsewhere.
- **Wall bracket, 2.0 mm:** SendCutSend or OSH Cut 5052 H32 0.080 in with keyholes cut in. For the studs, use the McMaster 4 mm / 6 mm shoulder screws and size the keyholes to suit, or have custom 3.5 / 6.5 mm studs turned with the knob parts.
- **Light channel:** Krylon Fusion matte white is the cheap route; reflective film is quote-only or expensive.

**Device B**
- **Knurled ring and base:** quote PCBWay (knurling listed, bead blast plus anodise by RAL/Pantone) and JLCCNC (state the 0.6 mm pitch and ask). Fictiv is the US-facing option with "grey" anodise; ask about knurling. First article: MJF PA12 black, or SLM AlSi10Mg at PCBWay.
- **Cup and carrier:** JLC3DP SLA black resin, or MJF PA12; the 1 mm wall is at the MJF minimum.
- **Light-pipe ring:** not sourced. Suggested routes are a clear SLA resin print (PCBWay lists UTR-8100 transparent) or machined acrylic; a 2.1 mm wall in 7.9 mm acrylic is not a safe laser cut.
- **Black lens, 1.5 mm:** Ponoko black acrylic 1.5 mm for an opaque lens. If the window must be transparent, use Ponoko clear 1.5 mm and back-paint or mask it black.
- **Foot plate, 1.2 mm stainless:** SendCutSend or OSH Cut 304 at 0.048 in, with the silicone sheet bonded on.

## UNCONFIRMED

- All McMaster-Carr prices and stock.
- Shapeways, Sculpteo and Craftcloud: wall minimums, black dye, bead blast, instant quoting and prices.
- Whether JLC3DP and PCBWay offer black dye or bead blast on MJF.
- Knurling at 0.6 mm pitch at any vendor; knurling at all at Xometry and Fictiv.
- Dark grey anodise by name anywhere except Fictiv's "grey".
- OSH Cut minimum part and feature sizes; Xometry stainless and 5052 thickness lists.
- Ponoko thickness lists: each acrylic page also shows a conflicting "min/max thickness" field, so confirm 2.0 mm clear and 1.5 mm black in the quote tool.
- No Amazon listing was verified for any item.
- A small pack of black M2.5 x 6 countersunk screws.
- Dimensions of the CNC Kitchen M2.5 insert; the VXB insert price.
- A purchasable 0.3 or 0.5 mm adhesive-backed black polyurethane foam with a price (Stockwell is quote-only).
- Anti-glare film prices; TAP Plastics prices.
- A black, adhesive-backed 0.8 mm silicone sheet.
- Loctite 641 from a US seller with stock.
- Every price marked "snippet" above.

Other URLs relied on: https://www.xometry.com/capabilities/3d-printing-service/ , https://www.protolabs.com/services/cnc-machining/ , https://www.pcbway.com/rapid-prototyping/cnc-machining/ , https://jlccnc.com/help/article/Surface-Treatment-for-CNC-Machining , https://www.xometry.com/resources/machining/knurling , https://www.protolabs.com/en-gb/resources/blog/what-is-knurling/ , https://www.protolabs.com/services/3d-printing/direct-metal-laser-sintering/ , https://jlc3dp.com/3d-printing/selective-laser-melting , https://www.canalplastic.com/collections/acrylic-sheets , https://www.eplastics.com/sheets/acrylic-plexiglass , https://www.mcmaster.com/product/90485A418/ , https://www.mcmaster.com/product/99461A931/ , https://3dprint.com/314952/shapeways-relaunched-with-all-assets-under-one-roof/
