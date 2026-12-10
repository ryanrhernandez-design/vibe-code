# Door status sign

A battery-powered sign for an office door that shows a status message in text and colour, set from a tactile knob on the desk.

![Sign and selector](mechanical/out/renders/family.png)

- **Sign:** 209 × 144 × 21.5 mm. A 7.5 in black/white e-paper display inside a seamless RGB light frame, on a hidden wall bracket.
- **Selector:** Ø80 × 34 mm puck. A knurled aluminium ring with 24 detents, a round reflective display and a matching light ring.
- **Link:** Bluetooth LE. No phone app for day-to-day use.

Status: concept-level mechanical design. Nothing has been built or measured. Electronics and firmware are not started.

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

## Rebuilding

Needs Python 3 with `cadquery`, `matplotlib`, `numpy` and `pillow`.

```sh
cd mechanical/cad
python3 build.py       # fit checks, masses, STEP and meshes into ../out
python3 drawings.py    # section and dimension drawings
python3 power.py       # battery-life and detent estimates
```

`build.py` exits non-zero if any part interferes or a clearance is below its limit. To change the design, edit `params.py` and rebuild.

The shaded renders need Node with `playwright` and `three`:

```sh
cd mechanical
python3 render/textures.py out/tex [bold-condensed-font-file]
node render/run.js "$PWD/out/mesh" "$PWD/out/tex" /path/to/node_modules/three out/renders
```
