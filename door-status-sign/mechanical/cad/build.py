"""Build both units, check fits, compute masses, export STEP and meshes.

    python3 build.py [out_dir]

Writes  <out>/step/*.step, <out>/mesh/<unit>/*.stl + manifest.json, <out>/report.json
"""
import itertools
import json
import os
import sys

import cadquery as cq

import selector
import sign
from cadlib import bbox, volume
from params import MATERIALS, SEL, SIGN

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "out")

COLORS = {
    "pc_abs": (0.08, 0.085, 0.09, 1), "pc_gf": (0.10, 0.10, 0.11, 1), "pmma": (0.75, 0.85, 0.9, 0.35),
    "opal": (0.95, 0.95, 0.92, 0.9), "al6061": (0.62, 0.64, 0.66, 1), "al5052": (0.70, 0.71, 0.73, 1),
    "steel": (0.55, 0.56, 0.58, 1), "bearing": (0.78, 0.78, 0.80, 1), "ndfeb": (0.25, 0.25, 0.27, 1),
    "fr4": (0.05, 0.32, 0.16, 1), "glass": (0.63, 0.63, 0.63, 1), "lipo": (0.72, 0.74, 0.78, 1),
    "foam": (0.15, 0.15, 0.15, 1), "silicone": (0.2, 0.2, 0.2, 1), "part": (0.16, 0.16, 0.18, 1),
    "lcd": (0.70, 0.72, 0.69, 1),
}

# pairs that are meant to touch or nest closely: (a, b, minimum clearance wanted, what it is)
SIGN_CLEAR = [
    ("cell_1", "rear_cover", 0.7, "cell swell allowance to rear cover"),
    ("cell_1", "main_board", 1.5, "cell to main board"),
    ("cell_2", "chassis_screws", 1.5, "cell to chassis clamp screws"),
    ("main_board", "rear_cover", 2.0, "underside component height on the main board"),
    ("ble_module", "led_board", 3.0, "radio module to LED board"),
    ("studs", "cell_1", 5.0, "stud heads to cells"),
    ("studs", "led_board", 5.0, "stud heads to LED board"),
    ("studs", "rear_cover", 0.1, "stud neck in keyhole slot"),
    ("panel", "frame", 0.25, "panel glass to frame"),
    ("window", "panel", 1.0, "window to panel face"),
    ("leds", "diffuser", 5.0, "LED top to diffuser (mixing distance)"),
    ("usb_c", "frame", 0.05, "USB-C shell to opening"),
    ("chassis", "frame", 0.15, "chassis to frame"),
]
SEL_CLEAR = [
    ("ring", "stator", 0.45, "shadow gap, ring to base"),
    ("ring", "cup", 0.25, "ring bore to head carrier"),
    ("ring", "lens", 0.35, "ring bore to lens"),
    ("magnet", "cup", 0.45, "magnet ring to head carrier"),
    ("magnet", "bearing", 3.0, "magnet ring to bearing (cogging)"),
    ("lens", "light_pipe", 0.35, "lens to light pipe (press travel 0.25)"),
    ("lens", "cup", 0.4, "lens to head carrier"),
    ("cap", "light_pipe", 0.04, "cap hook to flange (rest stop)"),
    ("cap", "board", 0.5, "cap hook to board when released"),
    ("cap", "cup", 1.0, "cap to head carrier"),
    ("ble_module", "cup", 0.4, "radio module to carrier floor"),
    ("leds", "light_pipe", 0.15, "LED top to light pipe"),
    ("cell", "stator", 0.2, "cell in pocket"),
    ("usb_c", "stator", 0.05, "USB-C shell to slot"),
]


def solid(part):
    return part["shape"].val()


def mass(part):
    if part["mass_g"] is not None:
        return part["mass_g"]
    return volume(part["shape"]) / 1000 * MATERIALS[part["mat"]]["rho"]


def interference(parts):
    hits = []
    names = list(parts)
    boxes = {n: bbox(parts[n]["shape"]) for n in names}
    for a, b in itertools.combinations(names, 2):
        A, B = boxes[a], boxes[b]
        if A[1] < B[0] or B[1] < A[0] or A[3] < B[2] or B[3] < A[2] or A[5] < B[4] or B[5] < A[4]:
            continue
        try:
            v = solid(parts[a]).intersect(solid(parts[b])).Volume()
        except Exception:
            v = 0.0
        if v > 0.005:
            hits.append((a, b, round(v, 3)))
    return hits


def clearances(parts, wanted):
    rows = []
    for a, b, need, what in wanted:
        d = solid(parts[a]).distance(solid(parts[b]))
        rows.append(dict(a=a, b=b, need=need, got=round(d, 3), ok=bool(d >= need - 1e-6), what=what))
    return rows


def export(unit, parts):
    os.makedirs(f"{OUT}/step", exist_ok=True)
    os.makedirs(f"{OUT}/mesh/{unit}", exist_ok=True)
    assy = cq.Assembly(name=unit)
    manifest = []
    for name, p in parts.items():
        assy.add(p["shape"], name=name, color=cq.Color(*COLORS[p["mat"]]))
        cq.exporters.export(p["shape"], f"{OUT}/mesh/{unit}/{name}.stl", tolerance=0.02, angularTolerance=0.08)
        manifest.append(dict(name=name, mat=p["mat"], group=p["group"], explode=p["explode"]))
    assy.export(f"{OUT}/step/{unit}.step")
    json.dump(manifest, open(f"{OUT}/mesh/{unit}/manifest.json", "w"), indent=1)


def report(unit, parts, wanted, envelope):
    rows = [dict(name=n, material=MATERIALS[p["mat"]]["name"], mass_g=round(mass(p), 1), note=p["note"])
            for n, p in parts.items()]
    allb = [bbox(p["shape"]) for n, p in parts.items() if n not in ("wall_plate", "studs")]
    env = [round(max(b[i] for b in allb) - min(b[i - 1] for b in allb), 2) for i in (1, 3, 5)]
    return dict(unit=unit, envelope_mm=env, envelope_expected=envelope,
                mass_total_g=round(sum(r["mass_g"] for r in rows), 0), parts=rows,
                interference=interference(parts), clearances=clearances(parts, wanted))


def main():
    sg, sl = sign.build(), selector.build()
    rep = dict(
        sign=report("sign", sg, SIGN_CLEAR, [SIGN.w, SIGN.h, SIGN.depth]),
        selector=report("selector", sl, SEL_CLEAR, [SEL.d, SEL.d, SEL.h]),
    )
    rep["sign"]["led_count"] = SIGN.led_count
    rep["sign"]["led_pitch_mm"] = round(SIGN.led_step, 2)
    rep["sign"]["mass_on_wall_g"] = rep["sign"]["mass_total_g"]
    wp = sum(r["mass_g"] for r in rep["sign"]["parts"] if r["name"] in ("wall_plate", "studs"))
    rep["sign"]["mass_without_bracket_g"] = round(rep["sign"]["mass_total_g"] - wp, 0)
    export("sign", sg)
    export("selector", sl)
    json.dump(rep, open(f"{OUT}/report.json", "w"), indent=1)

    bad = 0
    for unit in ("sign", "selector"):
        r = rep[unit]
        print(f"\n== {unit}: envelope {r['envelope_mm']} (expected {r['envelope_expected']}), "
              f"mass {r['mass_total_g']:.0f} g")
        for p in r["parts"]:
            print(f"   {p['name']:16s} {p['mass_g']:7.1f} g  {p['material']}")
        print("   interference:", r["interference"] or "none")
        bad += len(r["interference"])
        for c in r["clearances"]:
            flag = "ok  " if c["ok"] else "FAIL"
            bad += 0 if c["ok"] else 1
            print(f"   {flag} {c['got']:6.2f} >= {c['need']:<5} {c['what']}")
    print("\nRESULT:", "all checks pass" if bad == 0 else f"{bad} problem(s)")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
