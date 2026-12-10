# Mechanical specification

Door status sign and desk selector, revision A (concept-level mechanical design).

Everything here is generated from, or checked against, the parametric CAD in `cad/`. Dimensions are in millimetres. Nothing has been built or measured yet, so this is a design to prototype from, not a released drawing set.

![Sign and selector to scale](out/renders/family.png)

## 1. Design basis

Decisions carried in from the planning conversation:

| Topic | Decision |
|---|---|
| Scope | One-off first, product later: pre-certified radio modules, mouldable geometry |
| Selector | Separate wireless desk unit, Bluetooth LE to the sign |
| Messages | 8 to 12 or more, editable wirelessly |
| Sign power | Rechargeable Li-ion, USB-C |
| Status colour | Seamless RGB light frame around black/white e-paper text |
| Lighting | Persistent: the frame stays lit for as long as a status is showing. No motion or proximity sensing |
| Response | Light changes within about 1 s, text within about 3 s |

Assumptions I made where no answer was given. Each is a parameter in `cad/params.py`:

- **Display size:** 7.5 in panel (Good Display GDEY075T7). A 13.3 in version needs a new housing.
- **Selector form:** round puck with a rotating outer ring.
- **An "off" position exists:** the light is off only when the selector is set to off or away.
- **Default light level:** 500 cd/m², adjustable.

## 2. Door sign

![Sign, front three-quarter view](out/renders/sign-hero-red.png)

### 2.1 Summary

| Item | Value |
|---|---|
| Envelope | 209 × 144 × 21.5, corner radius 13 |
| Front face to door | 24.0 (2.0 bracket, 0.5 pad, 21.5 sign) |
| Mass, sign | 734 g from CAD; allow about 755 g with fasteners, wiring and adhesive |
| Mass, wall bracket with studs | 80 g |
| Display | 7.5 in e-paper, 800 × 480, active area 163.2 × 97.92 |
| Light frame | 6.5 wide, 641 mm long, 128 RGB LEDs at 5.0 pitch |
| Battery | 2 × 10 Ah Li-polymer pouch cells in parallel, 20 Ah, 74 Wh |
| Charging and wired power | USB-C, centre of the bottom edge |
| Housing material | PC/ABS (radio-transparent), matte black |

### 2.2 Front face

![Front view with dimensions](out/drawings/sign-front.png)

From the outer edge inward, on every side:

| Zone | Width | Notes |
|---|---|---|
| Housing rim | 3.5 | Front outer edge radius 1.0 |
| Light frame | 6.5 | Opal diffuser, flush with the face, corner radii 9.5 outside and 3.0 inside |
| Inner wall | 1.5 | Separates the light from the window |
| Black band | 10.9 | Printed on the rear of the window |
| Display | 163.2 × 97.92 | Clear aperture 164.2 × 98.9 |

The window is one piece of 2.0 PMMA, 185.6 × 120.6, covering the display and the black band. It is the only glossy-to-satin surface on the face, so the sign reads as a dark panel inside a line of light.

### 2.3 Depth stack

![Edge section](out/drawings/sign-edge-section.png)

Measured from the rear face (z = 0) to the front face (z = 21.5):

| Layer | z from | z to | Thickness |
|---|---|---|---|
| Rear cover, inset | 0.0 | 2.0 | 2.0 |
| Clearance for cell swell | 2.0 | 2.8 | 0.8 |
| Cell | 2.8 | 14.8 | 12.0 |
| Cell adhesive | 14.8 | 15.0 | 0.2 |
| Chassis plate | 15.0 | 16.5 | 1.5 |
| Backing foam | 16.5 | 17.0 | 0.5 |
| E-paper panel | 17.0 | 18.25 | 1.25 |
| Foam gasket | 18.25 | 18.55 | 0.3 |
| Housing web | 18.55 | 19.35 | 0.8 |
| Window adhesive | 19.35 | 19.5 | 0.15 |
| Window | 19.5 | 21.5 | 2.0 |

The light engine sits beside this stack, in the perimeter:

| Layer | z from | z to |
|---|---|---|
| LED board, 0.8 thick, 9.0 wide ring | 11.7 | 12.5 |
| Light cavity, 5.0 wide | 12.5 | 19.0 |
| Opal diffuser, 2.5 thick | 19.0 | 21.5 |

### 2.4 Light engine

- **Layout:** 128 RGB LEDs on a frame-shaped board, facing forward into a 5.0 × 6.5 cavity closed by the diffuser.
- **Mixing distance:** 5.8 from the LED top to the diffuser against a 5.0 pitch. This ratio is the main control on visible dots, and it needs an optical mock-up before the housing is committed (see section 6).
- **Cavity finish:** matte white inside the cavity only (paint or a white insert). The housing is black, which would otherwise absorb about half the light.
- **Light blocking:** the inner wall is 2.25 thick at the cavity. The window's edge must be painted black so light cannot pipe sideways into the window.
- **Drive:** all LEDs show the same colour, so the board needs three constant-current channels, not addressable LEDs. That is cheaper and more efficient at low current.
- **Heat:** 0.3 to 0.6 W spread around the perimeter. No heat sinking is needed.

### 2.5 Display mounting

- The panel is loaded from the rear into a bay 186 × 121, against a 0.3 black foam gasket on the housing web.
- The active area is centred on the housing. The panel's borders are unequal (3.49 top, 9.79 bottom, 3.50 sides), so the glass sits 3.15 low. The black band hides this.
- A 1.5 aluminium chassis plate presses the panel forward through 0.5 foam.
- The chassis locates on four housing columns (Ø4.6 at x ±89.3, y ±38) and is clamped by thread-forming screws with Ø6 washers. The washers bear on the column ends, so the foam compression is set by the column height and not by screw torque.
- The display's 24-way tail leaves the bottom edge of the glass, wraps round a notch in the chassis and drops to a connector on the main board. The tail is 24 long, which is why the main board is on the centre line.

### 2.6 Inside the rear bay

![Rear cover removed](out/renders/sign-inside.png)

| Item | Size | Position |
|---|---|---|
| Cells, 2 off | 60 × 110 × 12 each | x ±54, bonded to the chassis with stretch-release adhesive |
| Main board | 44 × 139 × 1.6 | Centre spine, full height, on four 9.2 standoffs from the chassis |
| USB-C receptacle | Standard 16-pin | Bottom end of the board, opening 9.4 × 3.6 in the bottom wall |
| Radio module | About 10 × 15 | Top end of the board, antenna in the top channel, clear of the chassis and bracket |
| Free channel | 9.5 wide, 9.7 deep | Runs round the perimeter under the LED board; holds the cover bosses and the bracket studs |

### 2.7 Rear cover and wall mount

![Rear view with dimensions](out/drawings/sign-rear.png)

- **Rear cover:** 2.0 PC/ABS, inset inside the side wall so no seam shows from the side. Six M2.5 countersunk screws into heat-set inserts in Ø6 bosses.
- **Wall bracket:** 2.0 aluminium, 203 × 100, with a 124 × 48 lightening window. It fixes to the door with four screws or VHB tape and is hidden behind the sign.
- **Hanging:** four shoulder studs (Ø3.5 neck, Ø6.5 head) at 193 × 70 centres engage keyholes in the rear cover. Offer the sign up 7 high, push on, slide down 7.
- **Retention:** a detent bump holds the sign down in normal use. A door that slams needs a positive lock; a single screw up through the bottom wall into the bracket is the intended fix and is not yet modelled.

![Rear view and bracket](out/renders/sign-rear.png)

### 2.8 Sections

![Section A-A](out/drawings/sign-section-a.png)

![Section B-B](out/drawings/sign-section-b.png)

### 2.9 Parts

![Exploded view](out/renders/sign-exploded.png)

| Part | Material and process | Mass, g |
|---|---|---|
| Housing frame | PC/ABS, moulded (one-off: printed) | 68 |
| Rear cover | PC/ABS | 65 |
| Window | 2.0 PMMA, anti-glare hard coat, UV-absorbing, black print on rear | 53 |
| Diffuser | Opal PMMA, 6.5 × 2.5 ring | 12 |
| LED board with 128 LEDs | FR-4, 0.8 | 10 |
| E-paper panel | GDEY075T7 | 44 |
| Gasket and backing foam | PU foam, 0.3 and 0.5 | 3 |
| Chassis plate | Aluminium 5052, 1.5, laser cut | 89 |
| Cells, 2 off | Li-polymer pouch, 10 Ah each | 370 |
| Main board, standoffs, connectors, screws | FR-4, 1.6 | 22 |
| **Sign total** (from unrounded values) | | **734** |
| Wall bracket and 4 studs | Aluminium 5052, 2.0; steel studs | 80 |

### 2.10 Colour, material and finish

| Surface | Finish |
|---|---|
| Housing | Matte black, fine texture, close to RAL 9005. No logo on the front |
| Light frame, unlit | Soft white opal, satin surface |
| Light frame, lit | Even colour with no visible LED dots |
| Window | Satin anti-glare, black band with a sharp printed edge |
| Display | Light grey background, dark grey text (35% reflectance, 8:1 contrast per the datasheet) |
| Screws | Black, on the rear only |

### 2.11 Battery life with persistent lighting

Persistent lighting moves the sign from months per charge to weeks. The light frame draws about 0.28 W at 500 cd/m²; everything else in the sign averages under 1 mW.

| Light level | Power | 4 h lit every day | 9 h lit on weekdays | Always lit |
|---|---|---|---|---|
| 250 cd/m² | 0.14 W | 15 weeks | 9 weeks | 18 days |
| 500 cd/m² | 0.28 W | 8 weeks | 5 weeks | 9 days |
| 1000 cd/m² | 0.56 W | 4 weeks | 2.5 weeks | 5 days |

- These are estimates from `cad/power.py`, not measurements. The LED efficiency and optical efficiency assumptions could each be off, so treat every figure as right to within a factor of two.
- For scale, white paper under bright shop lighting is roughly 150 to 300 cd/m². 500 cd/m² reads as clearly lit; 1000 cd/m² reads as vivid.
- With the light off the same pack lasts about three years, limited by self-discharge.
- The USB-C port also accepts permanent power. If a cable to the door is acceptable, the battery becomes a backup and the light level stops mattering.

## 3. Desk selector

![Selector, three-quarter view](out/renders/selector-hero-red.png)

### 3.1 Summary

| Item | Value |
|---|---|
| Envelope | Ø80 × 34 |
| Mass | 361 g from CAD |
| Control | Rotating outer ring, 24 detents per turn (15° each), plus a press on the top face |
| Display | 1.39 in round reflective memory LCD, 280 × 280, active Ø35.3 |
| Light | RGB ring Ø46.6 to Ø50.8 under the lens, matches the sign's colour |
| Battery | 502535 Li-polymer cell, about 400 mAh, USB-C at the rear |

### 3.2 Architecture

![Selector section](out/drawings/selector-section.png)

Four groups, bottom to top:

- **Stator:** one aluminium part forming the base (Ø76), the bearing seat and a hollow column (Ø50 outside, Ø40 bore). It carries the battery pocket, the USB-C slot and the two detent plungers.
- **Rotor:** the ring (Ø80, 22.6 tall) with the bearing's outer race and the encoder magnet ring. Nothing electrical rotates.
- **Head:** a carrier cup screwed to the top of the column. It clamps the bearing's inner race and holds the main board, LEDs and light-pipe ring. It does not turn.
- **Cap:** lens, display and cap carrier. It moves 0.25 down on a press.

Wires from the battery and USB-C run up the column bore to the main board, so the electronics sit directly under the display and the ring is purely mechanical.

### 3.3 Axial stack

| Feature | z from | z to |
|---|---|---|
| Foot (1.2 stainless plate, 0.8 silicone face) | 0.0 | 2.0 |
| Base, Ø76 | 1.0 | 10.5 |
| Shadow gap | 10.5 | 11.0 |
| Ring, Ø80 | 11.0 | 33.6 |
| Bearing 6810-2RS (50 × 65 × 7) | 11.6 | 18.6 |
| Carrier floor | 18.6 | 20.1 |
| Encoder magnet ring (Ø60 / Ø54 × 3) | 22.0 | 25.0 |
| Main board, Ø50.4 × 0.8 | 22.6 | 23.4 |
| Tact switches | 23.4 | 25.9 |
| Light-pipe ring | 24.2 | 32.1 |
| Cap carrier | 27.4 | 31.5 |
| Display | 31.5 | 32.4 |
| Lens, Ø52.8 × 1.5 | 32.5 | 34.0 |

The lens stands 0.4 proud of the ring, so it stays proud when pressed.

### 3.4 Rotation and detent

- **Bearing:** one thin-section deep-groove bearing. The inner race is clamped between the stator shoulder and the carrier floor by three M2 screws.
- **Detent:** two M4 spring ball plungers in the base, 180° apart at radius 34.5, run on 24 conical pockets (Ø3.4, 0.3 deep, 10° flank) in the underside of the ring.
- **Torque:** about 30 mN·m from geometry with 2.5 N plungers, up to about 49 mN·m with friction. That is 0.8 to 1.2 N at the rim. Plunger depth is adjustable from underneath before the foot goes on.
- **Preload:** the plungers push the ring up with about 5 N, which takes the play out of the bearing. Because that force lifts the ring, the outer race is bonded into the ring with retaining compound.
- **Wear:** steel balls on anodised aluminium. Specify hard anodise on the ring underside, or fit a pressed-in stainless track for production.

### 3.5 Position sensing

- A 24-pole bonded magnet ring in the rotor passes two Hall latches on the edge of the main board, 37.5° apart, which is a quarter of an electrical cycle.
- Each detent gives two quadrature edges, so direction and count are unambiguous and no contact parts wear.
- The radial gap from the magnet to the sensors is about 2.7, through the 1.0 wall of the carrier.
- The magnet ring is 3.4 above the bearing to limit magnetic drag on the steel balls.

### 3.6 Press

- Three tact switches at 120° on radius 14, wired in parallel. A press anywhere on the lens closes at least one, and the other two limit tilt.
- Use 1.0 N switches. That gives roughly 1 N at the edge and up to 3 N at the centre.
- Three hooks on the cap carrier catch under a flange inside the light-pipe ring. They set the rest height and keep the cap captive.

### 3.7 Light and display

- Twelve RGB LEDs on radius 24.35 shine up into a clear ring (Ø50.8 / Ø46.6) with a frosted top.
- The lens is black-masked except for the display window (Ø35.3) and a frosted annulus over the light pipe, 2.1 wide.
- The display is reflective and has no backlight, so it stays readable with the unit asleep.

### 3.8 Parts

![Selector exploded view](out/renders/selector-exploded.png)

| Part | Material and process | Mass, g |
|---|---|---|
| Ring | Aluminium 6061, turned, knurled, anodised | 137 |
| Stator | Aluminium 6061, turned and milled, anodised | 86 |
| Bearing | 6810-2RS | 52 |
| Foot | 1.2 stainless plate, 0.8 silicone face | 40 |
| Magnet ring | Bonded NdFeB, 24 poles | 8 |
| Cap carrier | PC/ABS | 8 |
| Cell | 502535 Li-polymer | 8 |
| Head carrier | PC, 20% glass filled | 6 |
| Lens | 1.5 PMMA, hard coated, printed on the rear | 4 |
| Light-pipe ring | Clear PMMA | 3 |
| Boards, display, switches, plungers | | 9 |
| **Total** | | **361** |

### 3.9 Colour, material and finish

| Surface | Finish |
|---|---|
| Ring and base | Bead-blasted 6061, anodised graphite grey |
| Ring grip | Fine straight knurl, 0.6 pitch, in a 15 band (z 14.8 to 29.8); smooth above and below |
| Ring top edge | Radius 1.0 |
| Lens | Gloss black, 0.3 chamfer |
| Base | Ø76, 2 inset from the ring, behind a 0.5 shadow gap |
| Foot | Black silicone, not visible in use |

## 4. Checks run on the model

`cad/build.py` rebuilds both units and runs these checks. Current result: all pass.

- **Envelope:** sign 209 × 144 × 21.5 and selector Ø80 × 34, both as specified.
- **Interference:** no two parts overlap in either unit (every pair with touching bounding boxes was intersected).
- **Clearances:**

| Unit | Check | Required | Model |
|---|---|---|---|
| Sign | Cell to rear cover (swell) | 0.7 | 0.80 |
| Sign | Cell to main board | 1.5 | 2.00 |
| Sign | Main board underside to cover | 2.0 | 2.20 |
| Sign | Radio module to LED board | 3.0 | 3.70 |
| Sign | Stud heads to cells | 5.0 | 9.25 |
| Sign | Panel glass to housing | 0.25 | 0.30 |
| Sign | Window to panel face | 1.0 | 1.25 |
| Sign | LED top to diffuser | 5.0 | 5.80 |
| Selector | Ring to base (shadow gap) | 0.45 | 0.50 |
| Selector | Ring bore to head carrier | 0.25 | 0.30 |
| Selector | Ring bore to lens | 0.35 | 0.40 |
| Selector | Magnet ring to bearing | 3.0 | 3.40 |
| Selector | Lens to light pipe (travel is 0.25) | 0.35 | 0.40 |
| Selector | Cap hook to board at rest (travel is 0.25) | 0.5 | 0.65 |

- **Desk grip:** with a 0.8 friction coefficient the foot resists about 66 mN·m before the puck turns on the desk. That is 2.2 times the nominal detent torque and only 1.4 times the upper estimate, so the detent should be tuned to 35 mN·m or less.

These are nominal-geometry checks. No tolerance stack-up, drop, or stress analysis has been done.

## 5. Building the first unit

| Part | One-off route |
|---|---|
| Sign housing and rear cover | MJF nylon, dyed black and bead-blasted, or SLA with matte 2K paint. The 0.8 web is printable in both |
| Window | Laser-cut 2.0 PMMA, anti-glare film on the front, black mask painted or vinyl on the rear |
| Diffuser | Laser-cut opal PMMA. Stock sheet is 3.0, so either skim it to 2.5 or deepen the seat by 0.5 |
| Chassis and bracket | Laser-cut 5052 sheet; self-clinching or shoulder-screw studs |
| Ring and stator | CNC turned, pockets and slots on a fourth axis, bead-blast and anodise |
| Head carrier and cap carrier | SLA or MJF |
| Light-pipe ring | Turned PMMA, or clear SLA polished on the end faces |
| Lens | Laser-cut 1.5 PMMA with a printed or painted mask |

## 6. Open items and risks

In rough order of how much they could change the design:

1. **Light uniformity.** A 5.8 mixing distance over a 5.0 pitch is at the edge of what an opal diffuser hides, and the inner corner radius is only 3.0. Build a 100 mm straight and one corner as an optical mock-up first. The fallback is a deeper cavity, which makes the sign thicker.
2. **Radio through metal.** The sign's antenna sits a few millimetres from a possibly steel door and under the LED board's copper. The selector's antenna is inside an aluminium ring and can only radiate through the lens. Test both with development kits in mock housings before layout. Fallbacks: a flex antenna on the inside of the sign's top wall; a polymer base or a slot in the selector.
3. **Battery life against the original goal.** Persistent lighting gives weeks per charge, not months. See section 2.11.
4. **Cell dimensions.** 60 × 110 × 12 for a 10 Ah cell comes from retailer listings. Get a datasheet with swell limits before ordering housings.
5. **Round display supply.** The Sharp LS014B7DD01 needs its availability and tail geometry confirmed. The cap carrier is the only part that depends on it.
6. **Display tail.** The offset direction of the tail (5.2 from centre) and its bend in 1.75 of space must be checked on a sample panel.
7. **Door slam.** Add and test the lock screw.
8. **Magnetic drag.** The magnet ring may add faint uneven detents as the bearing balls pass. If it does, use a bearing with ceramic balls or move to an inductive encoder.
9. **Cap feel.** Three switches under a rigid cap can feel uneven. Check on the prototype; a single centre switch with a stabiliser is the alternative.
10. **Moulding.** The 4.25 wall beside the light cavity needs coring out before tooling. The printed one-off does not care.
11. **Ambient light sensor.** Intended behind an ink window in the black band; not yet placed.

## 7. Files

| Path | Contents |
|---|---|
| `cad/params.py` | Every dimension, in one place |
| `cad/sign.py`, `cad/selector.py` | CadQuery models |
| `cad/build.py` | Fit checks, masses, STEP and mesh export |
| `cad/drawings.py` | Section and dimension drawings |
| `cad/power.py` | Battery-life and detent estimates |
| `render/` | Shaded renders of the CAD (three.js in headless Chromium) |
| `out/step/sign.step`, `out/step/selector.step` | Assemblies with named parts |
| `out/drawings/`, `out/renders/` | Images used in this document |
| `out/report.json` | Masses, clearances and check results from the last build |
