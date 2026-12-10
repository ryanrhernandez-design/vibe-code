# ChatGPT prompt pack: photoreal photos and videos

Prompts for generating photorealistic images and video of the door sign and desk selector as designed in `mechanical/SPEC.md`. Every dimension, material and colour below comes from that design.

## How to use it

1. **Start a new chat and attach the reference renders.** They fix the geometry so ChatGPT does not invent its own. Attach these from `mechanical/out/renders/`:
   - `sign-front-red.png`, `sign-hero-red.png`, `sign-edge-detail.png`
   - `selector-hero-red.png`, `selector-top-green.png`, `selector-side.png`
   - `family.png` (shows the two to scale)
2. **Paste the product brief** (section 1) as the first message. It asks ChatGPT to confirm and wait.
3. **Paste one shot prompt per message** (sections 2 and 3). Stay in the same chat so the brief and references keep applying.
4. **If a result is wrong,** use the correction lines in section 4 instead of rewriting the prompt.

**About video.** As of December 2026, third-party reports say OpenAI shut Sora down during 2026 and that ChatGPT now generates images but has no built-in video. I could not confirm this on OpenAI's own pages. If your ChatGPT offers video, the video prompts work as written. If it does not, generate the stills first, then use each still as the first frame in an image-to-video tool (some run as apps inside ChatGPT) with the same video prompt.

## 1. Product brief (paste first, with the reference images)

```text
You are producing photorealistic product photography and video of one specific
product. It is a real industrial design with fixed geometry. Treat the attached
images as CAD references for shape and proportion only: match their geometry
exactly, and replace their flat CAD shading with real materials, real lighting
and real camera optics. Do not redesign, simplify or embellish anything.

The product is a pair of devices.

=== DEVICE A: THE DOOR SIGN ===
Shape: a slim landscape slab with rounded corners, 209 mm wide, 144 mm tall,
21.5 mm deep (width to height 1.45:1; depth is one tenth of the width).
Corner radius 13 mm. Flat front, flat sides square to the front, a small 1 mm
radius on the front edge. It hangs flat on a vertical surface on a hidden
bracket and floats 2.5 mm off that surface, leaving a thin shadow line.

Front face, from the outer edge inward, identical on all four sides:
1. Rim: 3.5 mm of matte black housing.
2. Light frame: one continuous glowing line, 6.5 mm wide, running round the
   whole perimeter with rounded corners (outer corner radius 9.5 mm, inner
   3 mm). It is an opal diffuser sitting flush with the face. It is lit in a
   single saturated colour, perfectly evenly: no LED dots, no hot spots, no
   gaps, no gradient. It looks like light inside frosted acrylic. It casts a
   faint coloured glow on the rim and on the wall close to the sign.
3. A 1.5 mm matte black line.
4. Window: one flat sheet with a satin anti-glare finish, 185.6 x 120.6 mm.
   Its outer 10.9 mm is a solid black border. Centred inside is the display.
5. Display: 163.2 x 97.9 mm (5:3), an e-paper screen.

The e-paper display is reflective like printed paper. It emits no light, has
no backlight and never glows. Its background is a flat light grey, clearly
greyer than white paper (like newsprint). Its text is dark charcoal, not pure
black. Text is in bold condensed sans-serif capitals (in the style of Barlow
Condensed Bold or DIN Condensed Bold), centred, with crisp hard edges. The
display surface sits about 1.3 mm behind the window, so there is slight depth
at its edges. The anti-glare window shows only soft, blurred reflections.

Housing: matte black polymer with a fine even texture, like a premium
thermostat. Not glossy, not metal. No logo, text, screws, buttons, seams,
vents, sensors or cables anywhere on the front or sides. The only port is one
USB-C socket in the centre of the bottom edge, visible only from below.

Status states (light colour, then exact display text):
- RED #FF3026: "IN A" on line one, "MEETING" on line two.
- AMBER #FF9E16: "ON THE" on line one, "PHONE" on line two.
- GREEN #28D75F: "AVAILABLE" large, with "KNOCK AND COME IN" small beneath.
- BLUE #2D7DFF: "FOCUS" on line one, "TIME" on line two.
- MAGENTA #EB37C8: "BACK AT" on line one, "2:30" on line two.
- OFF: light frame unlit, showing as a soft white opal line.
For two-line messages each line of capitals is about 30 mm tall and the longer
line spans about 80% of the display width.

=== DEVICE B: THE DESK SELECTOR ===
Shape: a solid round puck, 80 mm in diameter and 34 mm tall, sitting on a
desk. It is a knob: the outer ring turns, the centre does not.

From the desk upward:
1. Base: 76 mm diameter, 9.5 mm tall, plain. It sits on a hidden black
   silicone foot, 1 mm above the desk.
2. A 0.5 mm dark shadow gap all the way round.
3. Rotating ring: 80 mm diameter, 22.6 mm tall, overhanging the base by 2 mm.
   Its side has a band of fine straight knurling (vertical lines, 0.6 mm
   pitch) 15 mm tall, with a smooth 3.8 mm band above and below. The top
   outer edge has a 1 mm radius.
Base and ring are bead-blasted aluminium, anodised graphite grey: a dark
neutral grey with a soft satin sheen, not black, not chrome.

Top face, from the outside inward:
1. A flat ring of the same graphite aluminium, 13 mm wide.
2. A hairline gap.
3. A gloss black circular lens, 52.8 mm in diameter, standing 0.4 mm proud
   with a tiny chamfered edge. Inside the lens:
   a. a 1 mm black edge;
   b. a glowing light ring 2.1 mm wide (50.8 mm outer diameter) in the same
      colour as the sign's light frame, evenly lit, slightly frosted;
   c. a gloss black band 5.7 mm wide;
   d. a round display 35.3 mm in diameter in the centre.

The round display is a reflective memory LCD with no backlight: a pale
silver-grey background with dark charcoal content, like a sports watch
screen. It shows the current status in bold condensed capitals on one or two
lines, a very small line "ON THE DOOR" beneath, and ten small dots along the
top arc with one larger dot marking the position.

No other buttons, logos, text, screws or seams. A USB-C socket is set into
the back of the base and is not visible from the front.

How it is used: fingers grip the knurled ring and twist it in firm 15 degree
clicks. Pressing the centre lens gives a short click (it moves 0.25 mm).

=== RULES FOR EVERY IMAGE AND VIDEO ===
- Photorealistic, as if shot on a full-frame camera by a product
  photographer. Not a 3D render, not an illustration.
- Keep the exact proportions above. The sign is thin. The selector is low and
  wide. The light frame is a thin line, not a thick border.
- The two devices always show the same colour and the same status text.
- Light comes only from the light frame and the selector's light ring. The
  displays never glow.
- Display text must be exactly as written, correctly spelled, sharp and
  straight.
- Real materials: fine texture on the black housing, bead-blast grain and
  crisp knurling on the aluminium, soft blurred reflections on the window,
  sharp reflections on the gloss lens.
- No added logos, watermarks, captions, UI overlays, cables or stands.

Reply with a five-line summary of the two devices so I can check your
understanding. Do not generate anything yet.
```

## 2. Photo prompts

Paste one at a time after the brief. Each asks for a single image.

### P1. Sign, studio hero

```text
Generate one photorealistic image. Aspect ratio 4:3, highest quality.

Subject: the door sign in the RED state, display reading "IN A" / "MEETING".
Setting: mounted on a smooth warm-white wall in a photo studio.
Camera: three-quarter view from the left, about 30 degrees off the wall and
slightly above centre, 85 mm lens, f/8, whole sign sharp. The sign fills about
60% of the frame width.
Lighting: one large softbox high on the left, weak fill from the right. A
soft shadow falls down and to the right, with a thin shadow line where the
sign floats off the wall. The red light frame is the brightest thing in the
picture but is not clipped to white; it stays saturated red and puts a faint
red glow on the rim and the wall.
Show the 21.5 mm thickness of the left side clearly, in matte black.
```

### P2. Sign, straight-on catalogue shot

```text
Generate one photorealistic image. Aspect ratio 3:2, highest quality.

Subject: the door sign in the RED state, "IN A" / "MEETING".
Camera: perfectly straight on, centred, 100 mm lens, f/11, no perspective
distortion. The sign fills 70% of the frame width.
Setting: plain light grey wall, even soft light from above and both sides,
gentle shadow directly below.
The four sides of the light frame must be identical in width and brightness.
The display must look like paper under room light: grey, matte, unlit.
```

To get the other states, repeat P2 and change only the first line of the subject: "in the AMBER state, 'ON THE' / 'PHONE'", "in the GREEN state, 'AVAILABLE' with 'KNOCK AND COME IN' beneath", and so on.

### P3. Sign on the shop door, in context

```text
Generate one photorealistic image. Aspect ratio 3:2, highest quality.

Subject: the door sign in the RED state, "IN A" / "MEETING", mounted on an
office door seen from a factory shop floor.
Setting: a light grey painted steel door, 915 mm wide, in a painted block
wall. The sign is centred on the door at eye height (centre 1.5 m above the
floor). It is 209 mm wide, so it spans a little under a quarter of the door's
width. Bright, even high-bay LED lighting, about 5000 K. Polished concrete
floor. Machine tools, a tool chest and yellow floor markings to one side, out
of focus. No people.
Camera: eye level from 3 m away, slightly off axis, 50 mm lens, f/4, focus on
the sign.
The text must be readable at this distance. The red light frame is clearly
lit and noticeable even in the bright shop, without flare. The display is
lit only by the shop lights.
```

### P4. Sign, macro of the light frame corner

```text
Generate one photorealistic macro image. Aspect ratio 3:2, highest quality.

Subject: the lower-left corner of the door sign in the AMBER state.
Camera: close, low and from the left, 100 mm macro lens, f/5.6, focus on the
corner of the light frame, the far edge falling softly out of focus.
Show in order from the outside: the matte black side wall with fine texture,
the 1 mm radius on the front edge, the 3.5 mm rim, the 6.5 mm amber light
frame turning the corner as one unbroken even band, the thin black line, then
the satin black border of the window with a soft reflection, and the edge of
the grey e-paper display with part of a large charcoal letter.
The diffuser is flush with the rim. Its light is even with no dots.
```

### P5. Selector, hero on a desk

```text
Generate one photorealistic image. Aspect ratio 4:3, highest quality.

Subject: the desk selector in the RED state. Its display reads "IN A" /
"MEETING" with "ON THE DOOR" small beneath.
Setting: a matte walnut desk, clean, nothing else in focus. A keyboard edge
and a notebook are blurred in the background.
Camera: three-quarter view from the front-left, about 35 degrees above the
desk, 90 mm lens, f/8. The selector fills about half the frame width.
Lighting: soft window light from the left, a long soft highlight along the
graphite ring, crisp knurling, a clean reflection of the light source in the
gloss black lens, a soft contact shadow, and the thin shadow gap between the
ring and the base clearly visible. The red light ring under the lens glows
evenly.
```

### P6. Selector, top view

```text
Generate one photorealistic image. Aspect ratio 1:1, highest quality.

Subject: the desk selector in the GREEN state, seen from directly above. Its
display reads "AVAILABLE" with "ON THE DOOR" small beneath.
Camera: top-down, centred, 100 mm lens, f/11. The selector fills 65% of the
frame.
Setting: pale oak desk, soft even light from the top-left, soft shadow to the
lower-right.
Concentric rings from the outside in must be exact: graphite aluminium top
face, gloss black lens, thin green light ring, black band, round silver-grey
display. Keep the lens free of bright glare so the display is readable.
```

### P7. Selector, macro of the knurl and shadow gap

```text
Generate one photorealistic macro image. Aspect ratio 3:2, highest quality.

Subject: the side of the desk selector at desk level, AMBER state.
Camera: level with the desk, 100 mm macro lens, f/4, focus on the knurled
band.
Show the straight vertical knurling as fine, sharp, evenly spaced ridges in
graphite anodised aluminium, the smooth bands above and below it, the 1 mm
radius at the top edge, the 0.5 mm shadow gap, and the plain base set back
2 mm beneath. A sliver of the gloss lens and amber glow is visible at the
top. The surface has a fine bead-blast grain.
```

### P8. Selector in use

```text
Generate one photorealistic image. Aspect ratio 3:2, highest quality.

Subject: a hand turning the desk selector. Thumb and two fingers grip the
knurled ring from the side; the top stays fully visible. AMBER state, display
reading "ON THE" / "PHONE".
Setting: a tidy desk with a laptop edge and a desk phone handset blurred
behind. Natural daylight.
Camera: over the shoulder, 45 degrees above the desk, 70 mm lens, f/4, focus
on the selector's top face.
The hand is natural and relaxed with correct anatomy. The selector's size is
right for the hand: 80 mm across, about the width of a palm.
```

### P9. Both devices together

```text
Generate one photorealistic image. Aspect ratio 3:2, highest quality.

Subject: both devices in the RED state, "IN A" / "MEETING".
Setting: a studio set. The sign is mounted on a matte off-white wall panel.
The selector sits on a pale oak shelf in front of the wall, lower and to the
right.
Scale: the sign is 209 mm wide and the selector is 80 mm across, so the
selector is a little over a third of the sign's width.
Camera: 70 mm lens, f/8, both sharp, slightly left of centre.
Lighting: large soft source from the upper left. Both red lights match
exactly in hue.
```

### P10. Exploded views (optional)

Attach `sign-exploded.png` or `selector-exploded.png` with this prompt.

```text
Generate one photorealistic exploded-view product image based on the attached
exploded CAD render. Keep every part, its order and its spacing exactly as in
the render. Give each part its real material: matte black polymer, clear and
opal acrylic, brushed aluminium plate, silver battery pouches, matte black
circuit boards, a steel bearing, graphite anodised aluminium. Parts float in
line on a seamless light grey studio background with soft shadows beneath.
Aspect ratio 3:2 for the sign, 2:3 for the selector. No labels or text.
```

## 3. Video prompts

Each is one continuous shot of 6 to 10 seconds, 24 frames per second, 16:9 unless stated. Where a prompt names a still, generate that still first and use it as the first frame.

These rules apply to every video and are worth pasting with each one:

```text
Motion rules for this product:
- The devices are rigid. Their shape, proportions and details never change,
  bend or morph.
- The sign's light frame changes colour as a smooth crossfade lasting 0.4 s.
- The sign's e-paper display does not fade or animate. When it changes, the
  whole display flashes dark, then light, then shows the new text, within
  1.5 s. Between changes it is perfectly still.
- The selector's round display changes instantly, with no fade.
- The selector's ring turns in firm 15 degree steps. The centre does not turn.
- Display text stays sharp, straight and correctly spelled in every frame.
- No cuts, no text overlays, no logos.
```

### V1. Sign reveal

```text
First frame: the P1 still, but with the light frame off (soft white opal).
8 seconds. Slow push-in from three-quarter left, 85 mm lens look, shallow
arc of about 10 degrees.
0-2 s: the sign is unlit on the studio wall; the display reads "AVAILABLE"
with "KNOCK AND COME IN" beneath.
2-3 s: the light frame fades up to green and a faint green glow appears on
the wall around it.
3-8 s: the camera keeps moving in and settles; nothing else changes.
```

### V2. Status change on the door

```text
First frame: the P3 still, but in the GREEN state ("AVAILABLE").
8 seconds. Locked-off camera with a very slow push-in. Shop floor ambience.
0-2.5 s: green, steady.
2.5-2.9 s: the light frame crossfades from green to red.
3.2-4.7 s: the e-paper display flashes dark, then light, then shows "IN A" /
"MEETING".
4.7-8 s: red, steady, text sharp.
Nobody touches the sign. The change happens on its own.
```

### V3. Turning the selector

```text
First frame: the P8 still, in the GREEN state with the display reading
"AVAILABLE".
8 seconds. Camera over the shoulder, locked off, shallow depth of field.
0-1 s: the hand rests on the knurled ring.
1-1.5 s: the hand twists the ring one click clockwise. The display changes
instantly to "ON THE" / "PHONE" and the light ring changes to amber. The
position dot moves one place.
2-2.5 s: a second click. The display changes to "IN A" / "MEETING" and the
light ring changes to red.
3.5 s: a fingertip presses the centre lens briefly. A small tick mark appears
beside "ON THE DOOR".
4-8 s: the hand lifts away; the selector sits lit in red.
Only the outer ring rotates. The lens and display do not rotate.
```

### V4. The whole system in one shot

```text
10 seconds, split screen with a thin vertical divider. Left half: the
selector on a desk (as in P5). Right half: the sign on the shop door (as in
P3). Both start GREEN, "AVAILABLE".
0-1.5 s: both steady.
1.5-2 s: on the left, a hand turns the ring two clicks; the selector shows
"IN A" / "MEETING" in red.
3 s: on the right, the sign's light frame crossfades to red.
3.3-4.8 s: on the right, the e-paper display flashes and shows "IN A" /
"MEETING".
5 s: on the left, a small tick appears beside "ON THE DOOR".
5-10 s: both steady in red.
```

### V5. Colour run

```text
First frame: the P2 still.
10 seconds. Camera locked off, straight on.
The sign steps through its states, holding each for 2 seconds: RED "IN A" /
"MEETING", AMBER "ON THE" / "PHONE", GREEN "AVAILABLE", BLUE "FOCUS" /
"TIME", MAGENTA "BACK AT" / "2:30".
At each step the light frame crossfades in 0.4 s, then the display flashes
and shows the new text.
```

### V6. Turntables

```text
8 seconds. The desk selector in the RED state on a seamless mid-grey studio
surface, rotating one full turn on a turntable at constant speed. Camera
fixed, 30 degrees above, 90 mm lens look. A soft key light from the upper
left draws a moving highlight across the knurling. The display text turns
with the product and stays correct.
```

```text
8 seconds. The door sign in the BLUE state, "FOCUS" / "TIME", mounted on a
free-standing matte white panel. The camera arcs 60 degrees from front-left
to front-right at constant height, 85 mm lens look, showing the thin profile
and both side walls. Light frame steady.
```

## 4. Corrections

Paste the matching line when a result has one of these problems.

| Problem | Correction to paste |
|---|---|
| The display glows or looks like an LCD or OLED | "The display is e-paper: reflective, matte and unlit, like printed grey paper. Remove all glow and backlight from it." |
| Text is misspelled, warped or in the wrong font | "Regenerate with the display text exactly: [text]. Bold condensed sans-serif capitals, centred, sharp." |
| The light frame is thick, patchy or shows dots | "The light frame is a thin 6.5 mm line, 3% of the sign's width, perfectly even, with no dots or gaps." |
| The light frame is white-hot instead of coloured | "Lower the light frame's exposure so it stays saturated [colour] and does not clip to white." |
| The sign looks thick or like a tablet | "The sign is 21.5 mm deep, one tenth of its width, with flat matte black sides and no bezel buttons." |
| Extra buttons, logos, cables or screws appear | "Remove everything not in the brief: no logos, buttons, cables, screws or stands." |
| The selector looks tall or like a speaker | "The selector is 34 mm tall and 80 mm across, low and wide. The base is 2 mm smaller than the ring, behind a 0.5 mm gap." |
| The selector's whole top rotates in video | "Only the outer aluminium ring rotates. The black lens and display stay fixed." |
| The aluminium looks black or chrome | "The aluminium is graphite grey, bead-blasted and anodised, with a soft satin sheen." |
| The two devices show different colours | "Both lights must be the same hue: [hex]." |
| Geometry drifts from the references | "Match the attached CAD reference exactly for shape and proportion. Change only materials and lighting." |

## 5. Settings that help

- Ask for one image per message. Variations in one grid drift more.
- Keep display text short and in quotes, as above. Long text is where spelling fails.
- For print-quality stills, ask for the largest size offered, then upscale the best result.
- Generate the first-frame stills before any video, and approve them first. Video quality follows the still.
- If results drift after many messages, start a new chat and paste the brief and references again.
