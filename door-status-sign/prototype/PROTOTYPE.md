# Prototype build guide: door status sign and desk selector

**Can it be built? Yes, on paper.** Both devices fit their bought parts inside the same outside shape as the product design (sign 209 × 144 × 21.5 mm, selector Ø80 × 34 mm). I rebuilt both housings in CAD around off-the-shelf boards and checked every part for interference and clearance: all checks pass.

**What that does not prove.** Nothing has been printed, wired or powered. Nine dimensions the makers do not publish are assumed in the CAD and must be measured first. The firmware's hardware layer has never been compiled for the board. Treat this as a build plan with known unknowns, not a tested kit.

**Read with:** [`BOM.md`](BOM.md) (what to buy), [`../firmware/README.md`](../firmware/README.md) (building the firmware), [`../webapp/README.md`](../webapp/README.md) (the setup page), `../mechanical/out/proto/` (files to print and cut).

## 1. How the prototype differs from the product design

| Product design (`mechanical/SPEC.md`) | Prototype | Effect |
|---|---|---|
| Custom main board and LED board in the sign | Dev boards on a printed tray; a flexible LED strip | None outside. Inside is hand-wired |
| 128 LEDs on a rigid board, facing forward | 131-LED strip standing on edge, facing sideways into a white cavity | Indirect light. Evenness is the main thing to test |
| 20 Ah of cells | 12 Ah (two 6 Ah cells) | About 3 weeks per charge where the spec estimates 5 |
| Hidden wall bracket on shoulder studs | Four screws in the door or wall, through keyholes in the rear cover | Same hanging method, no bracket to make |
| Machined, knurled aluminium ring | Printed ring with 72 grip flutes | Lighter (selector about 200 g against 360 g), so it needs ballast |
| Moulded 24-pole magnet ring | 24 disc magnets pressed into printed pockets | Same signal to the sensors |
| Reflective round display, always readable | Backlit round touch display that sleeps after 10 s | Screen is dark between uses |
| Top cap presses down on switches | Tap the display glass | No moving cap |
| Selector on a battery | Selector powered from USB-C | A cable on the desk |
| Matte acrylic window | Clear acrylic with anti-glare film | Similar look |
| Low-power firmware | Not done yet | Battery life will be shorter than estimated until sleep is implemented and measured |

## 2. Before printing: measure the bought parts

The makers do not publish these sizes. Each is one number in the `BUY` block at the top of `mechanical/cad/proto.py`. Measure, edit, and run `python3 proto.py`: it rebuilds every file and fails loudly if anything no longer fits.

| Part | Dimension | Assumed (mm) | Margin in the CAD |
|---|---|---|---|
| XIAO nRF52840 | Height, no header pins | 4.5 | 4.8 to the chassis |
| DESPI-C02 display adapter | Height with its pin header removed | 4.0 | 0.47 under the display tail. Tight |
| Adafruit 4755 charger | Height | 8.0 | 1.3 to the chassis. Remove the DC jack if taller |
| Adafruit 4090 USB-C breakout | Board thickness | 1.6 | Sets the height of the wall opening, which is oversized to forgive it |
| WS2812C strip | Thickness over the LEDs | 1.3 | 4 mm space, so not critical |
| Side-emitting strip | Thickness over the LEDs | 2.25 | 0.6 to the bezel skirt |
| Round Display | Board thickness | 1.6 | See next row |
| Round Display | Height from its board down to the bottom of a plugged-in XIAO | 8.5 | 4.1 to the cup floor |
| Round Display | Diameter of the display under the cover glass | 38 | Passes through a 40 mm opening |

Also note which face of the DESPI-C02's connector has the contacts, and try the display tail in it before the adapter is taped down. If the tail would have to twist, use the tail extension from the parts list.

## 3. Parts to make

Files are in `mechanical/out/proto/`: `stl/` to print, `dxf/` to laser cut, `step/` for each assembly, `drawings/` for the three drawings below, `report.json` for every size and clearance.

| Part | Orientation and settings | Fits to check on the first print |
|---|---|---|
| Sign frame | Front face down, with supports. About 63 cm² of ledge behind the window sits 2 mm above the bed and cannot print without them. Black | The 0.8 mm ledge behind the window: if it prints badly, thicken `web_t` or use a print service |
| Sign rear cover | Outer face down, no supports. Black | Drops into the frame with 0.2 mm all round |
| Sign cavity floor | Flat, white. Or cut it from 0.8 mm white sheet with the DXF | Sits on the step at the back of the light cavity |
| Sign tray | Plate down, posts up, no supports | Four posts reach the chassis |
| Selector ring | Top face down, no supports. Use 0.1 mm layers for at least the last millimetre: the detent dimples are only 0.3 mm deep and print as flat pockets at 0.2 mm | Bearing seat (65.1 for a 65.0 bearing) and one magnet pocket (3.15 for a 3.0 magnet). Print this part first |
| Selector stator | Base down, no supports. One 21 mm bridge over the USB pocket | Bearing slides onto the 49.9 column. Tap the two 3.4 holes M4 |
| Selector cup | Floor down, white | Hall sensors slide into their guides |
| Selector bezel | Top face down. Natural or translucent filament, 100% infill. The 1.7 mm ledge the glass rests on prints as an overhang: support it or clean it up | Display glass (43.0) drops into its 43.4 recess and sits flush |
| Selector foot | Flat | |
| Window, diffuser, chassis | Laser cut from the DXFs: 2.0 clear acrylic, 3.0 opal acrylic, 1.6 (0.063 in) aluminium | DXF units are millimetres |

Printed threads: the M2 screws cut their own thread in 1.6 to 1.7 mm pilot holes. The six rear-cover bosses take M2.5 heat-set inserts in 4.0 mm holes. Small printed holes come out undersize, so run a drill through any that bind.

**What has been checked for printing.** I screened the STL files, and have not sliced or printed them. All are closed meshes. The largest part needs a 210 × 150 mm bed. In the orientations above only the sign frame needs supports; the bezel has one short ledge.

**Without a laser cutter.** Two of the three cut parts can be printed instead, untested: `stl/alt-sign-diffuser.stl` in natural or translucent filament at 100% infill, and `stl/alt-sign-chassis.stl` in the stiffest filament to hand. The window cannot be printed: cut it from 2.0 mm clear acrylic or polycarbonate sheet using the DXF as a template.

## 4. Wiring

Use the XIAO's pin names as printed on Seeed's pinout. Do not fit header pins to the sign's XIAO: solder wires to its edge pads so it stays low.

### Sign

![Inside the sign's rear bay](../mechanical/out/proto/drawings/sign-proto-bay.png)

| From | To | Notes |
|---|---|---|
| USB-C breakout VBUS, GND | Charger `VBUS`, `GND` pads | Power in at the bottom wall |
| Each cell + | One MF-R300 fuse, then both joined to the plug for the charger's `Lipo Batt` socket | Join the cells only when their voltages are within 0.05 V of each other |
| Each cell − | Joined to the same plug | Check the plug's polarity against the board's marking |
| Charger `Load Out` | XIAO `BAT+` and `BAT−` pads (underside) | The XIAO runs from this and measures it |
| Charger `Load Out` | Strip switch `VIN`, `GND` | |
| Strip switch `VOUT` | Strip +5V | Strip ground to common ground |
| XIAO `D7` | Strip switch `ON` | High turns the strip's supply on. Leave the board's own slide switch off |
| XIAO `D6` | 330 Ω, then strip data in | |
| XIAO `3V3`, `GND` | Display adapter `3.3V`, `GND` | Fit the 470 µF and 100 nF capacitors across these two pins at the adapter |
| XIAO `D0` | Adapter `RES` | |
| XIAO `D1` | Adapter `CS` | |
| XIAO `D2` | Adapter `BUSY` | |
| XIAO `D3` | Adapter `D/C` | |
| XIAO `D8` | Adapter `SCK` | |
| XIAO `D10` | Adapter `SDI` | |
| Charger `PGOOD` | 2.2 kΩ, then XIAO `D4` | Low when wall power is present |
| Charger `CHG` | 2.2 kΩ, then XIAO `D5` | Low while charging |

Notes on the sign's power:

- **Keep the status-line resistors at 2.2 kΩ.** The firmware reads these lines with the XIAO's internal pull-up (about 13 kΩ). With 2.2 kΩ in series the pin sits at about 0.5 V when the charger pulls low. A large protective value such as 47 kΩ would leave it at about 2.6 V, which reads as high. Before connecting them, check with a meter that the two pads never sit above 3.6 V with wall power in; Adafruit's page does not say what the status LEDs are tied to. If they do, leave both lines unconnected and set `PIN_PGOOD` and `PIN_CHG` to -1.
- **Charge current.** The charger's default is 1 A. Leave it there: the cells' charge rating was not found.
- **Strip supply.** The strip runs from the charger's load output, 3.0 to 4.4 V, not from 5 V. Colours may shift toward red as the cells run down. If that is objectionable, a 5 V boost converter between the switch and the strip is the fix.
- **Two USB sockets.** The wall inlet carries power only. The XIAO's own socket (for firmware and USB setup) is reachable with the rear cover off. Plugging it in with the cells connected is safe: the XIAO's small charger adds about 50 mA.
- **The adapter's `RESE` switch.** The right position for this panel is unconfirmed. Waveshare uses 0.47 Ω for its own 7.5 in panel.

### Selector

| From | To | Notes |
|---|---|---|
| XIAO | Round Display sockets | Solder the XIAO's header pins and plug it in |
| Base USB-C breakout VBUS | Schottky diode, then XIAO `5V` | Stripe toward the XIAO |
| Base USB-C breakout GND | XIAO `GND` | |
| XIAO `5V` | Silicon diode, then strip +5V | Stripe toward the strip. Drops the strip's supply to about 4.3 V so it reads 3.3 V data reliably |
| XIAO `D9` | 330 Ω, then strip data in | |
| XIAO `3V3`, `GND` | Both Hall sensors' supply and ground | |
| Hall sensor at 15° output | XIAO `D0` | |
| Hall sensor at 52.5° output | XIAO `D2` | |

Round Display switches: slide switch **ON**; the two-way switch block with position 1 **OFF** (frees `D0`) and position 2 **ON** (lets `D6` drive the backlight). No SD card. The display and touch use `D1`, `D3`, `D4`, `D5`, `D6`, `D7`, `D8` and `D10` through the sockets.

**Never have both of the selector's USB sockets plugged in at once.** The XIAO's `5V` pin is its USB power line, so the base inlet would feed 5 V back into the computer's port. For firmware upload, unplug the base cable first.

Wires to the XIAO are soldered to the tops of its header pins or to the Round Display's socket pins, and run down through the cup and the column into the base.

## 5. Bring-up on the bench, before any assembly

Do these in order. Each step tests one new thing.

1. **Compile both sketches.** This has never been done. Expect to fix small errors in `DoorSignBoard.h` and the sketches; see the firmware README.
2. **Sign board alone.** Flash a bare XIAO with `sign.ino`. Open the setup page, connect by USB, send the example list. This proves the protocol and the flash storage on real hardware.
3. **Sign display.** Wire the adapter, capacitors and panel. With no list stored, a test pattern should appear; with a list, the first status.
4. **Sign light.** Feed the strip from the XIAO's `5V` pin for this test only, with `LED_MAX_MA` set to 400. Check colour order: if red and green are swapped, change `LED_TYPE` to `NEO_RGB`.
5. **Strip standing current.** With the light off and the strip switch bypassed, measure the strip's current. About 0.1 mA is the good revision; tens of milliamps is the old one, and the switch then matters.
6. **Selector board.** Plug a XIAO into the Round Display, set the switches, flash `selector.ino`. It should read "No list yet." Send the list by USB.
7. **Knob input by hand.** Wire both Hall sensors on flying leads. Pass alternate faces of a magnet across each sensor's marked face: its output should flip between 0 V and 3.3 V and stay there. A sound magnet flips the sensor from 8 mm away or more; the design needs it to work at 2.3 mm. Counting is tested properly once the ring is assembled. Tap the glass: the selector should send.
8. **Bluetooth.** Connect the setup page to each device by Bluetooth. Then power both: the selector should find the sign by itself, and a knob step followed by a tap (or a pause of about a second) should change the sign within a few seconds.
9. **Range at the real door.** Tape the sign's XIAO where the sign will hang and put the selector on the desk. If the link is unreliable through the door, find out now. The XIAO sits at the top of the sign with only the printed rear cover between it and the door.
10. **Charger alone.** Power the charger from USB with nothing on its outputs and check 4.4 V or less at `Load Out`. Then connect one cell, then both.

## 6. Light-frame mock-up

Do this before printing the frame: it is the least certain part of the appearance.

![Section through the light frame](../mechanical/out/proto/drawings/sign-proto-light-frame.png)

How the light is hidden: no LED faces the diffuser. The strip stands on edge against the outer wall and fires sideways at the white inner wall, 3.7 mm away. The diffuser sees a lit white wall, not a row of LEDs, and the 3.0 mm opal sheet (about 45% transmission) blurs what ripple is left. The ring is cut in one piece, so the lit line has no joints.

1. Print `stl/mockup-light-channel.stl` floor down in white, or in any colour and paint the inside matte white. It is the real cavity (5.0 mm wide, 6.0 mm deep) round one corner, 110 × 45 mm, with no supports.
2. Stand the strip on edge against the outer wall with its LEDs facing the inner wall, so light reaches the diffuser only after bouncing.
3. Lay the uncut 3.0 mm opal sheet on top. The walls stop where the diffuser's rear face sits, so the sheet is at the real distance. View it from 2 m and from arm's length in a bright room, in red, green, amber and white.
4. If dots or brighter patches show, try in this order: the continuous-line comparison strip; a second layer of diffuser; a deeper channel (`cavity_d` in `proto.py`, which makes the sign thicker).
5. Look at the corner separately. The LEDs converge there, so it may look brighter than the straights. If it does, the firmware can dim the corner LEDs, because each one is set separately; that is not written yet.
6. For a matte face that does not mirror the shop lights, wet-sand the front of the diffuser with 800 to 1000 grit. Try it on an offcut first.
7. Check the strip survives the corner, which has an outer radius of about 9 mm. If it does not, cut it into four straight runs and bridge each corner with three short wires.

## 7. Assembling the sign

![Section through the sign](../mechanical/out/proto/drawings/sign-proto-section.png)

1. Press the six M2.5 inserts into the frame's bosses with a soldering iron.
2. Paint the inside of the light cavity matte white, masking everything else, or line both of its walls with white tape. The frame is black, and the light only reaches the diffuser by bouncing off these walls.
3. Window: film on the front, black vinyl border on the rear, then bond it into the front pocket with thin tape.
4. Diffuser ring: press into its seat at the front. Glue sparingly at four points.
5. Turn the frame face down. Run the strip round the light cavity on edge, LEDs facing inward, starting and ending at the wire slot at the bottom (8 to 16 mm right of centre, seen from the front). Count the LEDs and set `LED_COUNT`.
6. Glue the white cavity floor over the cavity, with the strip's three wires through its slot.
7. Lay the panel face down on the ledge with its tail at the bottom edge. Stick the foam sheet to the back of the panel area, lay the chassis plate over it, and fix it with four M2 screws and washers. Tighten only until the panel stops moving: the glass is 1.25 mm thick.
8. Fold the tail back over the chassis edge in a gentle U. Do not crease it.
9. Stick the cells to the chassis with the stretch-release strips, one each side, 54 mm from centre.
10. Tape the boards to the tray in the positions shown in the bay drawing, wire them, then tape the tray's four posts to the chassis. Plug the tail into the adapter last.
11. Power up and check everything before closing. Fit the rear cover with six M2.5 screws.
12. Hang the sign on four #6 (or M3.5) pan-head screws at 193 × 70 mm centres. The heads must be 7 mm across or less, with 2.5 to 3 mm left between the door and the underside of each head. The sign goes on over the heads and drops 7 mm.

## 8. Assembling the selector

![Section through the selector](../mechanical/out/proto/drawings/selector-proto-section.png)

1. **Magnets.** Press the 24 magnets into the ring's pockets from inside, alternating poles: mark one face of each magnet with a pen before starting, and check each against its neighbour (adjacent magnets should attract side by side). Glue each one before fitting the next, flush with the bore or below it: a loose magnet jumps to its neighbours, and one standing proud rubs the cup, which clears the bore by 0.75 mm. Afterwards run a spare magnet on a stick round the bore: it should pull and push in turn at every pocket.
2. **Bearing.** Slide the bearing onto the stator's column until it sits on the shoulder. Glue the ring onto the bearing's outer race; keep glue away from the seals.
3. **Plungers.** Tap the two holes in the base M4 and screw the plungers in from below until the ring clicks cleanly into each of its 24 positions. Fit one plunger first: a printed ring is light, and one may feel better than two.
4. **Cup.** Screw the cup to the top of the column with three M2 screws. This clamps the bearing's inner race.
5. **Sensors.** Slide the two Hall sensors into their guides at 15° and 52.5°, flat marked face outward against the cup wall, leads down through the slots.
6. **Strip.** Cut 22 LEDs of side-emitting strip and fit it round the inside of the cup wall above the sensors, emitting upward.
7. **Display.** Stick the display's glass rim to the bezel's ledge with thin tape, pass its wires down the column, and press the bezel into the cup.
8. **Base.** Tape the USB-C breakout into its pocket from below, add about 100 g of ballast in the centre pocket, and fit the foot with three M2 screws and four rubber feet.

The magnet pockets are offset 3.75° from the detent positions. That puts each sensor squarely in one magnet's field whenever the ring is resting in a detent, so the reading cannot flicker at rest. If the list steps the wrong way, set `KNOB_REVERSE` to 1.

**What the magnets do, and their size.** They carry no load. The bearing holds the ring on, the two ball plungers make the clicks, and the sign hangs on screws. The magnets only tell the two Hall sensors which way the ring turned, so the figure that matters is the field at the sensor, not pull force. `mechanical/cad/magnet_field.py` models it from the CAD and the sensor's data sheet:

| Case | Field at the sensor | Against the 3.8 mT worst-case threshold |
|---|---|---|
| 3 × 2 mm N48, nominal, 2.3 mm from magnet face to sensing element | 74 mT peak, 40 mT resting in a detent | 19 times |
| Gap 1 mm larger, sensor 1.5 mm off the magnet's axis, magnets 10% weak | 22 mT peak | 6 times |
| 2 × 1 mm N48, for comparison | 27 mT peak | 7 times |

The sensor has no upper field limit. Outside the ring the field is about 1 mT at the surface and 0.04 mT at 10 mm, which is the strength of the Earth's field. The magnets do put about 11 mT on the steel bearing 3.4 mm below them; if the ring feels faintly notchy between clicks, that is the cause. This is a model, not a measurement, and it leaves out the steel bearing's effect on the field.

## 9. What the CAD checked

`python3 proto.py` builds both units, checks every pair of parts for overlap, and measures the clearances below. It exits with an error if any fails. Current result: no interference in either unit, every clearance met.

| Sign | Got (mm) | Needs |
|---|---|---|
| Cell to rear cover (room for swelling) | 2.80 | 0.7 |
| Cell to tray | 0.75 | 0.5 |
| Cell to chassis clamp screws | 2.05 | 1.5 |
| Tallest board (charger) to chassis | 1.30 | 1.0 |
| XIAO to top wall | 0.60 | 0.5 |
| XIAO to light-cavity floor | 1.60 | 1.0 |
| Strip edge to diffuser | 2.00 | 1.5 |
| Window to panel face | 0.95 | 0.9 |
| Display tail over the adapter | 0.47 | 0.3 |
| Display tail length to spare (of 24) | 5.19 | 2.0 |

| Selector | Got (mm) | Needs |
|---|---|---|
| Ring to base (shadow gap) | 0.50 | 0.45 |
| Ring bore to cup | 0.50 | 0.45 |
| Magnet face to sensor body | 1.77 | 1.5 |
| Magnets to bearing | 3.40 | 3.0 |
| Sensors to strip | 0.50 | 0.3 |
| Strip to bezel skirt | 0.60 | 0.4 |
| Display stack to cup floor | 4.14 | 0.5 |
| Glass in its recess | 0.05 | 0.04 |
| Plungers to foot | 2.83 | 0.3 |

These are nominal sizes with no tolerance stack. The 10 Ah "1160100" cell size (60.5 × 103 × 11) was also run through the sign's checks and fits.

## 10. Known risks, most serious first

1. **Light evenness and strip bend.** Unproven until the mock-up. Fallbacks are in section 6.
2. **Radio range through the door.** Untested. If it fails at a steel door, the sign may have to hang on the wall beside it.
3. **First firmware compile.** The hardware layer is unproven. The tested core underneath limits how much can be wrong.
4. **Cells.** Uncertain to buy outside Canada; charge rating unknown. The sign can be developed on USB power while this is sorted out.
5. **Display tail.** 0.47 mm over the adapter and an unknown connector side. The tail extension is the fallback.
6. **Touch as the press action.** The touch chip's interrupt behaviour is assumed. If it proves unreliable, the fallback is a tact switch under the display wired to a spare pin.
7. **Battery life.** Not measurable until sleep is implemented. The light dominates anyway: at a clearly lit level the estimate is about 3 weeks on 12 Ah, and that estimate could be off by a factor of two.
8. **Printed 0.8 mm ledge and thin walls** on the sign frame may need a print service or a thicker ledge.
