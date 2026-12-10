"""Section and dimension drawings generated from the solid models.

    python3 drawings.py [out_dir]
"""
import os
import sys

import cadquery as cq
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.collections import LineCollection, PolyCollection
from matplotlib.patches import FancyBboxPatch, Patch

import selector
import sign
from params import SEL as Q
from params import SIGN as S

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "out", "drawings")
os.makedirs(OUT, exist_ok=True)

FILL = {
    "pc_abs": "#4a4e55", "pc_gf": "#6a5f78", "pmma": "#a9dcef", "opal": "#f6e7a8", "al6061": "#b8bec7",
    "al5052": "#cfd4da", "steel": "#7f8891", "bearing": "#93a4b8", "ndfeb": "#8f6fc4", "fr4": "#3f9460",
    "glass": "#e6c27d", "lipo": "#f2a65a", "foam": "#8a8a8a", "silicone": "#555555", "part": "#cc5a43",
    "lcd": "#8fd3bd",
}
LABEL = {
    "pc_abs": "PC/ABS housing parts", "pc_gf": "glass-filled PC", "pmma": "clear PMMA", "opal": "opal diffuser",
    "al6061": "aluminium 6061", "al5052": "aluminium 5052", "steel": "steel", "bearing": "bearing",
    "ndfeb": "magnet ring", "fr4": "circuit board", "glass": "e-paper panel", "lipo": "Li-polymer cell",
    "foam": "foam", "part": "electronic part", "lcd": "memory LCD",
}
INK = "#16181b"
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 13})


def section(parts, poly, u_axis, v_axis):
    """Cut every part with a flat polygon (3D points). Returns [(name, mat, triangles, outlines)]."""
    u, v = np.array(u_axis, float), np.array(v_axis, float)
    face = cq.Face.makeFromWires(cq.Wire.makePolygon([cq.Vector(*p) for p in poly], close=True))
    out = []
    for name, p in parts.items():
        try:
            sec = p["shape"].val().intersect(face)
        except Exception:
            continue
        tris, lines = [], []
        for f in sec.Faces():
            verts, idx = f.tessellate(0.02, 0.05)
            pts = np.array([[np.array(a.toTuple()) @ u, np.array(a.toTuple()) @ v] for a in verts])
            tris += [pts[list(t)] for t in idx]
            for e in f.Edges():
                n = 2 if e.geomType() == "LINE" else 28
                lines.append(np.array([[np.array(e.positionAt(t).toTuple()) @ u,
                                        np.array(e.positionAt(t).toTuple()) @ v]
                                       for t in np.linspace(0, 1, n)]))
        if tris:
            out.append((name, p["mat"], tris, lines))
    return out


def draw(ax, sec, lw=0.9, mats=None):
    mats = [] if mats is None else mats
    for name, mat, tris, lines in sec:
        ax.add_collection(PolyCollection(tris, facecolors=FILL[mat], edgecolors=FILL[mat], linewidths=0.7))
    for name, mat, tris, lines in sec:
        ax.add_collection(LineCollection(lines, colors=INK, linewidths=lw))
        if mat not in mats:
            mats.append(mat)
    return mats


BLUE = "#0b4f9c"


def hdim(ax, x0, x1, y_from, y, text, fs=12, above=True):
    """Horizontal dimension at height y with extension lines from y_from."""
    for x in (x0, x1):
        ax.plot([x, x], [y_from, y + (0.6 if y > y_from else -0.6)], color=BLUE, lw=0.6)
    ax.annotate("", (x0, y), (x1, y), arrowprops=dict(arrowstyle="<->", color=BLUE, lw=1.0, shrinkA=0, shrinkB=0))
    ax.text((x0 + x1) / 2, y, text, ha="center", va="bottom" if above else "top", fontsize=fs, color=BLUE)


def vdim(ax, y0, y1, x_from, x, text, fs=12, right=True, text_y=None):
    """Vertical dimension at position x with extension lines from x_from."""
    for y in (y0, y1):
        ax.plot([x_from, x + (0.6 if x > x_from else -0.6)], [y, y], color=BLUE, lw=0.6)
    ax.annotate("", (x, y0), (x, y1), arrowprops=dict(arrowstyle="<->", color=BLUE, lw=1.0, shrinkA=0, shrinkB=0))
    ax.text(x, (y0 + y1) / 2 if text_y is None else text_y, (" " + text) if right else (text + " "),
            ha="left" if right else "right", va="center", fontsize=fs, color=BLUE,
            bbox=dict(fc="white", ec="none", pad=0.6))


def call(ax, xy, xytext, text, fs=11.5, ha="left", va="center"):
    ax.plot([xy[0], xytext[0]], [xy[1], xytext[1]], color=INK, lw=0.7)
    ax.plot([xy[0]], [xy[1]], "o", ms=3, color=INK)
    pad = "  "
    ax.text(xytext[0], xytext[1], (pad + text) if ha == "left" else (text + pad) if ha == "right" else text,
            fontsize=fs, ha=ha, va=va, color=INK,
            bbox=dict(fc="white", ec="none", pad=1.0) if ha == "center" else None)


def column(ax, x, y_top, step, items, ha):
    """Evenly spaced callouts down one side: items = [(text, (tx, ty))]."""
    for i, (text, target) in enumerate(items):
        call(ax, target, (x, y_top - i * step), text, ha=ha)


def new_fig(xlim, ylim, width=13.0, top=1.15, bottom=0.15):
    """Figure whose axes match the drawing's aspect exactly, with a title strip on top."""
    h_ax = width * (ylim[1] - ylim[0]) / (xlim[1] - xlim[0])
    fig = plt.figure(figsize=(width, h_ax + top + bottom))
    ax = fig.add_axes([0, bottom / (h_ax + top + bottom), 1, h_ax / (h_ax + top + bottom)])
    ax.set_xlim(*xlim)
    ax.set_ylim(*ylim)
    ax.set_aspect("equal")
    ax.axis("off")
    return fig, ax


def save(fig, title, sub, name, dpi=160):
    h = fig.get_figheight()
    fig.text(0.025, 1 - 0.38 / h, title, ha="left", va="center", fontsize=20, fontweight="bold", color=INK)
    fig.text(0.025, 1 - 0.80 / h, sub, ha="left", va="center", fontsize=12.5, color="#444")
    path = f"{OUT}/{name}"
    fig.savefig(path, dpi=dpi, facecolor="white")
    plt.close(fig)
    print("wrote", path)


def mat_legend(ax, mats, **kw):
    ax.legend(handles=[Patch(facecolor=FILL[m], edgecolor=INK, label=LABEL[m]) for m in mats],
              frameon=False, fontsize=11, **kw)


def rect(pts_min, pts_max, fixed_axis, value):
    """Rectangle polygon in a principal plane."""
    (a0, b0), (a1, b1) = pts_min, pts_max
    if fixed_axis == "y":
        return [(a0, value, b0), (a1, value, b0), (a1, value, b1), (a0, value, b1)]
    return [(value, a0, b0), (value, a1, b0), (value, a1, b1), (value, a0, b1)]


# ------------------------------------------------------------------ sign
def sign_edge(parts):
    """Left edge, horizontal cut at y = 20 (clear of bosses and keyholes). Front face up."""
    sec = section(parts, rect((-200, -50), (-68.0, 80), "y", 20.0), (1, 0, 0), (0, 0, 1))
    fig, ax = new_fig((-127, -50), (-7.5, 31.5))
    mats = draw(ax, sec, lw=1.1)
    d, x0 = S.depth, -S.hw
    y = d + 2.0
    hdim(ax, x0, x0 + S.rim, d, y, f"rim {S.rim:g}", fs=11)
    hdim(ax, x0 + S.rim, -S.diff_in[0], d, y, f"light {S.diffuser_w:g}")
    hdim(ax, -S.diff_in[0], -S.pocket[0], d, y + 3.0, f"wall {S.inner_wall:g}", fs=11)
    xa = -(S.active_w / 2 + S.aperture_margin)
    hdim(ax, -S.pocket[0], xa, d, y, f"black band {xa + S.pocket[0]:.1f}")
    vdim(ax, 0, d, x0, x0 - 2.4, f"{d:g}", right=False, text_y=d + 1.6)
    call(ax, (-80, S.z_window_rear + 1.0), (-84, 28.6), "anti-glare window, black mask on its rear face")
    ax.plot([-68.0, -68.0], [-3.2, d + 0.6], color="#888", lw=0.8, ls=(0, (6, 3)))
    column(ax, -109.2, 19.6, 3.05, [
        ("opal diffuser, flush", (-S.led_c[0], S.z_diffuser_rear + 1.2)),
        ("light cavity 5.0 x 6.5", (-S.led_c[0], 16.2)),
        ("RGB LED, 5 mm pitch", (-S.led_c[0], S.z_cavity_rear + 0.35)),
        ("LED board 0.8", (-S.led_c[0] - 3.2, S.z_led_pcb_rear + 0.4)),
        ("free channel", (-97.5, 6.6)),
        ("side wall 2.0", (-S.hw + 1.0, 4.0)),
        ("rear cover, inset", (-99.0, 1.0)),
        ("wall bracket 2.0", (-98.0, -1.5)),
    ], "right")
    # depth stack, labels fanned out on the right
    xr = -65.0
    stack = [(S.z_window_rear, S.depth, f"window {S.window_t:g}"),
             (S.z_web_rear, S.z_web_front, f"web {S.web_t:g}"),
             (S.z_panel_front, S.z_web_rear, f"gasket {S.gasket_t:g}"),
             (S.z_panel_rear, S.z_panel_front, f"e-paper panel {S.glass_t:g}"),
             (S.z_chassis_front, S.z_panel_rear, f"foam {S.foam_t:g}"),
             (S.z_chassis_rear, S.z_chassis_front, f"chassis {S.chassis_t:g}"),
             (S.z_chassis_rear - S.cell_tape - S.cell[2], S.z_chassis_rear - S.cell_tape, f"cell {S.cell[2]:g}"),
             (0, S.cover_t, f"rear cover {S.cover_t:g}")]
    ys = [24.6, 22.0, 19.4, 16.8, 14.2, 11.6, 7.0, 1.0]
    for (z0, z1, t), yl in zip(stack, ys):
        ax.plot([xr, xr], [z0, z1], color=BLUE, lw=2.2, solid_capstyle="butt")
        ax.plot([xr - 0.7, xr + 0.7], [z0, z0], color=BLUE, lw=0.7)
        ax.plot([xr - 0.7, xr + 0.7], [z1, z1], color=BLUE, lw=0.7)
        ax.plot([xr + 0.7, xr + 3.2], [(z0 + z1) / 2, yl], color=BLUE, lw=0.6)
        ax.text(xr + 3.5, yl, t, fontsize=11.5, color=BLUE, va="center")
    mat_legend(ax, mats, loc="lower center", bbox_to_anchor=(0.5, -0.01), ncol=4)
    save(fig, "Door sign: edge section",
         "Horizontal cut through the left edge, front face at the top. Millimetres, generated from the CAD model.",
         "sign-edge-section.png")


def sign_full(parts):
    xlim, ylim = (-128, 128), (-17, 39)
    fig, ax = new_fig(xlim, ylim, width=14, top=1.5, bottom=0.05)
    a = section(parts, rect((-200, -50), (200, 80), "y", 35.0), (1, 0, 0), (0, 0, 1))
    mats = draw(ax, a, lw=0.6)
    hdim(ax, -S.hw, S.hw, S.depth, S.depth + 6, f"{S.w:g}")
    vdim(ax, 0, S.depth, S.hw, S.hw + 5, f"{S.depth:g}")
    call(ax, (-54, 8.8), (-54, -11.5), "cell 1: 10 Ah, 60 x 110 x 12", ha="center", va="top")
    call(ax, (54, 8.8), (54, -11.5), "cell 2: 10 Ah", ha="center", va="top")
    call(ax, (0, 5.0), (0, -11.5), "main board", ha="center", va="top")
    call(ax, (-96.5, 3.0), (-108, -11.5), "stud in keyhole", ha="center", va="top")
    call(ax, (20, -1.5), (27, -11.5), "wall bracket", ha="center", va="top")
    ax.text(-S.hw, 34.5, "A-A   horizontal cut through the upper studs (y = 35), front face up",
            fontsize=13, fontweight="bold", color=INK)
    save(fig, "Door sign: full sections", "Millimetres, generated from the CAD model. Section B-B is the next image.",
         "sign-section-a.png", dpi=150)

    fig, ax = new_fig(xlim, ylim, width=14, top=1.5, bottom=0.75)
    b = section(parts, rect((-200, -50), (200, 80), "x", 0.0), (0, 1, 0), (0, 0, 1))
    m2 = draw(ax, b, lw=0.6)
    hdim(ax, -S.hh, S.hh, S.depth, S.depth + 6, f"{S.h:g}")
    call(ax, (-67.5, 7.4), (-80, 7.4), "USB-C, bottom edge", ha="right")
    call(ax, (62, 7.0), (80, 7.0), "radio module,\nantenna at the top edge", ha="left")
    call(ax, (20, 5.0), (30, -11.5), "main board, centre spine, full height", ha="center", va="top")
    call(ax, (-59.4, 16.0), (-50, -11.5), "display tail wraps the chassis edge", ha="center", va="top")
    ax.text(-S.hh, 34.5, "B-B   vertical cut on the centre line, bottom edge at the left",
            fontsize=13, fontweight="bold", color=INK)
    for m in m2:
        if m not in mats:
            mats.append(m)
    fig.legend(handles=[Patch(facecolor=FILL[m], edgecolor=INK, label=LABEL[m]) for m in mats],
               loc="lower center", ncol=6, frameon=False, fontsize=11)
    save(fig, "Door sign: full sections", "Millimetres, generated from the CAD model.", "sign-section-b.png", dpi=150)


def rr(ax, hw, hh, r, **kw):
    ax.add_patch(FancyBboxPatch((-hw + r, -hh + r), 2 * (hw - r), 2 * (hh - r),
                                boxstyle=f"round,pad={r},rounding_size={r}" if r > 0 else "square,pad=0",
                                mutation_aspect=1, **kw))


def sign_plan():
    xlim, ylim = (-S.hw - 18, S.hw + 38), (-S.hh - 26, S.hh + 22)
    fig, ax = new_fig(xlim, ylim, width=11, top=1.2, bottom=0.05)
    rr(ax, S.hw, S.hh, S.r, fc="#2a2c30", ec=INK, lw=1.2)
    rr(ax, *S.diff_out, fc="#f6e7a8", ec=INK, lw=0.8)
    rr(ax, *S.diff_in, fc="#2a2c30", ec=INK, lw=0.8)
    rr(ax, *S.pocket, fc="#0d0d0f", ec=INK, lw=0.8)
    aw, ah = S.active_w / 2, S.active_h / 2
    rr(ax, aw, ah, 0, fc="#a0a0a0", ec=INK, lw=0.8)
    ax.text(0, 0, "active area\n163.2 x 97.9\n800 x 480 px", ha="center", va="center", fontsize=14, color=INK)
    hdim(ax, -S.hw, S.hw, S.hh, S.hh + 8, f"{S.w:g}")
    vdim(ax, -S.hh, S.hh, S.hw, S.hw + 7, f"{S.h:g}")
    hdim(ax, -aw, aw, -ah, -S.hh - 8, f"{S.active_w:g}", above=False)
    vdim(ax, -ah, ah, aw, S.hw + 20, f"{S.active_h:g}")
    call(ax, (S.hw - 3.8, S.hh - 3.8), (S.hw + 6, S.hh + 14), f"R{S.r:g}")
    call(ax, (-S.led_c[0], -40), (-S.hw - 16, -S.hh - 19), "light frame 6.5 wide, 641 mm long, 128 LEDs")
    call(ax, (0, -S.hh), (38, -S.hh - 19), "USB-C, bottom edge")
    call(ax, (-88, 52), (-S.hw - 16, S.hh + 14), "black band 10.9")
    save(fig, "Door sign: front", "Millimetres. The light frame is shown unlit.", "sign-front.png", dpi=150)

    fig, ax = new_fig(xlim, ylim, width=11, top=1.2, bottom=0.05)
    rr(ax, S.hw, S.hh, S.r, fc="#3a3d42", ec=INK, lw=1.2)
    rr(ax, S.bay[0] - S.cover_gap, S.bay[1] - S.cover_gap, S.bay[2], fc="#4a4e55", ec=INK, lw=0.8)
    pw, ph, _ = S.plate
    rr(ax, pw / 2, ph / 2, 4, fc="none", ec="#7db4f0", lw=1.4, ls="--")
    rr(ax, *S.plate_cutout, fc="none", ec="#7db4f0", lw=1.2, ls="--")
    sx, sy = S.stud_xy
    for a in (1, -1):
        for b in (1, -1):
            x, y = a * sx, b * sy
            ax.add_patch(plt.Circle((x, y - S.key_travel), S.key_entry_d / 2, fc="white", ec=INK, lw=0.8))
            ax.add_patch(plt.Rectangle((x - S.key_slot_w / 2, y - S.key_travel), S.key_slot_w, S.key_travel, fc="white", ec="none"))
            ax.add_patch(plt.Circle((x, y), S.key_slot_w / 2, fc="white", ec="none"))
            ax.add_patch(plt.Circle((x, y), S.stud_neck_d / 2, fc="#7f8891", ec=INK, lw=0.6))
    for x, y in S.boss_xy:
        ax.add_patch(plt.Circle((x, y), S.screw_csk / 2, fc="#cfd4da", ec=INK, lw=0.8))
        ax.plot([x - 1.2, x + 1.2], [y, y], color=INK, lw=0.8)
    hdim(ax, -sx, sx, sy, S.hh + 8, f"{2 * sx:g} between stud centres")
    vdim(ax, -sy, sy, sx, S.hw + 7, f"{2 * sy:g}")
    call(ax, (sx, -sy - S.key_travel), (S.hw + 4, -S.hh - 8), "keyhole: hang,\nslide down 7", va="top")
    call(ax, (-60, -67.5), (-40, -S.hh - 19), "6 cover screws, M2.5")
    call(ax, (-pw / 2 + 14, ph / 2), (-S.hw - 16, S.hh + 14), "wall bracket 203 x 100 x 2 (dashed)")
    save(fig, "Door sign: rear", "Millimetres. Rear cover, keyholes and the wall bracket outline.", "sign-rear.png", dpi=150)


# -------------------------------------------------------------- selector
def selector_section(parts):
    fig, ax = new_fig((-96, 96), (-19.5, 47), width=14, top=1.15, bottom=0.05)
    # left half: plane x = 0, y >= 0, drawn mirrored (u = -y) so the plunger is on the left
    a = section(parts, [(0, 0, -20), (0, 120, -20), (0, 120, 80), (0, 0, 80)], (0, -1, 0), (0, 0, 1))
    # right half: plane y = 0, x >= 0, through the USB-C port
    b = section(parts, [(0, 0, -20), (120, 0, -20), (120, 0, 80), (0, 0, 80)], (1, 0, 0), (0, 0, 1))
    mats = draw(ax, a, lw=1.0)
    mats = draw(ax, b, lw=1.0, mats=mats)
    ax.plot([0, 0], [-2.5, 37.5], color="#888", lw=0.8, ls=(0, (8, 3, 2, 3)))
    ax.text(-20, 43.2, "cut through a detent plunger", ha="center", fontsize=11.5, color="#444")
    ax.text(20, 43.2, "cut through the USB-C port", ha="center", fontsize=11.5, color="#444")
    hdim(ax, -Q.d / 2, Q.d / 2, Q.ring_z1, 38.6, f"Ø{Q.d:g}")
    hdim(ax, -Q.base_d / 2, Q.base_d / 2, Q.base_z0, -3.6, f"Ø{Q.base_d:g} base", above=False)
    vdim(ax, 0, Q.h, Q.d / 2, Q.d / 2 + 4.0, f"{Q.h:g}", text_y=2.2)
    vdim(ax, Q.ring_z0, Q.ring_z1, -Q.d / 2, -Q.d / 2 - 4.0, f"{Q.ring_z1 - Q.ring_z0:g}", right=False, text_y=9.0)
    column(ax, -52.5, 36.4, 3.25, [
        ("lens 1.5, press surface", (-15, 33.3)),
        ("round memory LCD", (-8, 31.95)),
        ("light-pipe ring", (-24.3, 30.0)),
        ("cap carrier, 0.25 travel", (-9, 29.4)),
        ("tact switch, 1 of 3", (-14, 24.6)),
        ("24-pole magnet ring", (-28.5, 23.5)),
        ("head carrier clamps the inner race", (-25.8, 19.3)),
        ("bearing 6810, 50 x 65 x 7", (-28.7, 15.0)),
        ("detent pocket, 1 of 24", (-34.5, 11.2)),
        ("M4 ball plunger", (-34.5, 7.0)),
        ("stator, one piece", (-28.0, 5.2)),
        ("foot, silicone face", (-18.0, 1.0)),
    ], "right")
    column(ax, 52.5, 36.4, 3.6, [
        ("ring: 6061, knurled, anodised", (36.5, 29.0)),
        ("head carrier", (26.0, 28.0)),
        ("RGB LED, 1 of 12", (24.35, 23.7)),
        ("main board", (15.0, 23.0)),
        ("radio module", (6.0, 21.6)),
        ("wiring column, Ø40 bore", (22.5, 14.0)),
        ("0.5 shadow gap", (39.0, 10.75)),
        ("USB-C charge port, rear", (33.0, 5.4)),
        ("cell 502535, about 400 mAh", (5.0, 4.9)),
    ], "left")
    mat_legend(ax, mats, loc="lower center", bbox_to_anchor=(0.5, -0.01), ncol=5)
    save(fig, "Desk selector: section",
         "Two half sections joined on the axis. Millimetres, generated from the CAD model.",
         "selector-section.png")


if __name__ == "__main__":
    for f in os.listdir(OUT):
        os.remove(os.path.join(OUT, f))
    sg = sign.build()
    sign_edge(sg)
    sign_full(sg)
    sign_plan()
    selector_section(selector.build())
