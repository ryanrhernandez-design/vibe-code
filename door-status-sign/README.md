# Door status sign

A battery-powered sign for an office door that shows a status message in text and colour, set from a tactile knob on the desk.

![Sign and selector](mechanical/out/renders/family.png)

- **Sign:** 209 × 144 × 21.5 mm. A 7.5 in black/white e-paper display inside a seamless RGB light frame, on a hidden wall bracket.
- **Selector:** Ø80 × 34 mm puck. A knurled aluminium ring with 24 detents, a round reflective display and a matching light ring.
- **Link:** Bluetooth LE. No phone app for day-to-day use.

Status: designed and ready for a first prototype build. Nothing has been built, wired or measured yet.

- **Mechanical:** product design specified and modelled; a prototype variant of both housings fits off-the-shelf boards and passes its CAD fit checks.
- **Setup page:** complete, tested in a browser against a built-in simulator of both devices.
- **Firmware:** the logic is tested on a PC against that simulator. The hardware layer has not been compiled for the board or run.
- **Parts:** sourced, with prices and stock as seen on 9 to 10 December 2026.

To build the prototype, start with [`prototype/PROTOTYPE.md`](prototype/PROTOTYPE.md).

## What is here

| Path | Contents |
|---|---|
| [`mechanical/SPEC.md`](mechanical/SPEC.md) | The mechanical specification: dimensions, stack-ups, materials, parts, checks, open risks |
| `mechanical/cad/` | Parametric CadQuery models and the scripts that check and draw them |
| `mechanical/out/step/` | STEP assemblies of both units |
| `mechanical/out/drawings/` | Section and dimension drawings |
| `mechanical/out/renders/` | Shaded renders of the CAD |
| [`prompts/chatgpt-photo-video-prompt.md`](prompts/chatgpt-photo-video-prompt.md) | Prompt pack for photorealistic images and video of the design |
| [`prompts/chatgpt-master-prompt.txt`](prompts/chatgpt-master-prompt.txt) | The same brief and shots as one message to paste into ChatGPT, built from the prompt pack |
| `concept/` | Earlier 2D concept images, kept for reference |
| [`prototype/PROTOTYPE.md`](prototype/PROTOTYPE.md) | Prototype build guide: what differs from the product, wiring, bring-up order, assembly, fit checks, risks |
| [`prototype/BOM.md`](prototype/BOM.md) | Prototype parts list with sources, prices and stock as seen |
| [`prototype/ORDER-STAGE-1.md`](prototype/ORDER-STAGE-1.md) | Order sheet for the first purchase: what to put in each vendor's cart |
| `prototype/research/` | The sourcing research behind the parts list |
| `mechanical/out/proto/` | Prototype files: STL to print, DXF to laser cut, STEP assemblies, drawings, fit report |
| [`webapp/`](webapp/README.md) | The setup page for writing statuses and loading them into both devices. `webapp/dist/door-sign-setup.html` is the whole app in one file |
| [`firmware/`](firmware/README.md) | Arduino firmware for both devices (Seeed XIAO nRF52840) and its PC tests |
| [`firmware/PROTOCOL.md`](firmware/PROTOCOL.md) | The link protocol and the format of the list sent to each device |

## Rebuilding

Needs Python 3 with `cadquery`, `matplotlib`, `numpy` and `pillow`.

```sh
cd mechanical/cad
python3 build.py       # fit checks, masses, STEP and meshes into ../out
python3 drawings.py    # section and dimension drawings
python3 power.py       # battery-life and detent estimates
```

`build.py` exits non-zero if any part interferes or a clearance is below its limit. To change the design, edit `params.py` and rebuild.

The prototype variant is built separately:

```sh
python3 proto.py       # prototype housings: STL, DXF, STEP, drawings and fit report into ../out/proto
python3 magnet_field.py  # field of the knob's magnets at the Hall sensors, against the switching threshold
```

It applies the same checks. The sizes of the bought parts are in the `BUY` block at the top of `proto.py`.

The web app and firmware tests need Node, and g++ or clang++:

```sh
cd webapp && node test/node-test.js && node test/browser-test.js
sh firmware/test/run.sh
```

The shaded renders need Node with `playwright` and `three`:

```sh
cd mechanical
python3 render/textures.py out/tex [bold-condensed-font-file]
node render/run.js "$PWD/out/mesh" "$PWD/out/tex" /path/to/node_modules/three out/renders
```
