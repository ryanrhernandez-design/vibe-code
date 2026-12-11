"""Layout and section drawings of the prototype variant. Called by proto.py."""
import math
import os

import matplotlib.pyplot as plt
from matplotlib.patches import Circle, Rectangle

import drawings as D
from cadlib import bbox
from params import SEL as Q
from params import SIGN as S

D.FILL.update(print_black="#4a4e55", print_white="#e4e7ea", print_clear="#bfe3ee")
D.LABEL.update(print_black="printed, black", print_white="printed, white", print_clear="printed, translucent",
               fr4="circuit board or strip", lcd="round display stack", ndfeb="magnet", al5052="aluminium sheet",
               pmma="clear acrylic", opal="opal acrylic", glass="e-paper panel", lipo="Li-polymer cell",
               part="electronic part", steel="steel", bearing="bearing", foam="foam")

LIGHT_CUT_X = -30.0      # clear of the tray, the USB-C opening and the bosses

def _rect(ax, part, **kw):
    b = bbox(part["shape"])
    ax.add_patch(Rectangle((b[0], b[2]), b[1] - b[0], b[3] - b[2], **kw))
    return (b[0] + b[1]) / 2, (b[2] + b[3]) / 2, b


def sign_bay(P):
    """Rear view with the cover off. x is drawn reversed, as seen from behind."""
    import proto
    xlim, ylim = (S.hw + 92, -S.hw - 92), (-S.hh - 14, S.hh + 12)
    fig, ax = D.new_fig((xlim[1], xlim[0]), ylim, width=14, top=1.2, bottom=0.05)
    ax.set_xlim(*xlim)
    D.rr(ax, S.hw, S.hh, S.r, fc="#3a3d42", ec=D.INK, lw=1.2)
    D.rr(ax, *S.bay, fc="#5b6068", ec=D.INK, lw=0.8)
    cb = bbox(P["chassis"]["shape"])
    ax.add_patch(Rectangle((cb[0], cb[2]), cb[1] - cb[0], cb[3] - cb[2], fc="#cfd4da", ec=D.INK, lw=0.8))
    for n in ("cell_1", "cell_2"):
        x, y, b = _rect(ax, P[n], fc=D.FILL["lipo"], ec=D.INK, lw=0.9)
        ax.text(x, y, f"cell\n{b[1] - b[0]:g} x {b[3] - b[2]:g} x {b[5] - b[4]:g}", ha="center", va="center", fontsize=12)
    tb = bbox(P["tray"]["shape"])
    ax.add_patch(Rectangle((tb[0], tb[2]), tb[1] - tb[0], tb[3] - tb[2], fc="#787d86", ec=D.INK, lw=0.9))
    for x, y in proto.TRAY.post_xy:
        ax.add_patch(Circle((x, y), proto.TRAY.post_d / 2, fc="#4a4e55", ec=D.INK, lw=0.7))
    for x, y in S.boss_xy:
        ax.add_patch(Circle((x, y), S.boss_d / 2, fc="#4a4e55", ec=D.INK, lw=0.7))
        ax.add_patch(Circle((x, y), S.insert_d / 2, fc="#c9a227", ec=D.INK, lw=0.5))
    cx, cy = S.cboss_xy
    for a in (1, -1):
        for b in (1, -1):
            ax.add_patch(Circle((a * cx, b * cy), S.cwasher_d / 2, fc="#7f8891", ec=D.INK, lw=0.6))
    tl = bbox(P["panel_tail"]["shape"])
    ax.add_patch(Rectangle((tl[0], tl[2]), tl[1] - tl[0], tl[3] - tl[2], fc="#cc5a43", ec=D.INK, lw=0.6, alpha=0.75))
    centres = {}
    for n in ("usb_board", "despi", "load_switch", "charger", "xiao"):
        centres[n] = _rect(ax, P[n], fc=D.FILL["fr4"], ec=D.INK, lw=0.9)
    x, y, b = centres["usb_board"]
    ub = bbox(P["usb_c"]["shape"])
    ax.add_patch(Rectangle((ub[0], ub[2]), ub[1] - ub[0], ub[3] - ub[2], fc="#b8bec7", ec=D.INK, lw=0.7))
    right, left = -S.hw - 8, S.hw + 8          # drawing sides after the flip
    items_r = [("XIAO nRF52840, antenna end up", centres["xiao"][:2], 62),
               ("tray post, 4 off", proto.TRAY.post_xy[3], 44),
               ("charger with power path", (centres["charger"][0] - 8, centres["charger"][1]), 16),
               ("display adapter DESPI-C02", (centres["despi"][0], centres["despi"][1] + 8), -14),
               ("display tail, 24 long", ((tl[0] + tl[1]) / 2 - 3, -53.0), -40),
               ("USB-C breakout, power in", (-8.0, -S.bay[1] + 6), -62)]
    for text, target, y in items_r:
        D.call(ax, target, (right, y), text, ha="left")
    items_l = [("cover boss with M2.5 insert, 6 off", S.boss_xy[0], 76),
               ("chassis clamp screw, 4 off", (cx, cy), 52),
               ("printed tray, 46 wide", (22.0, 14.0), 14),
               ("switch for the strip supply", (centres["load_switch"][0] + 5, centres["load_switch"][1]), -34),
               ("chassis plate", (70.0, -57.0), -57)]
    for text, target, y in items_l:
        D.call(ax, target, (left, y), text, ha="right")
    D.save(fig, "Door sign prototype: inside the rear bay",
           "Seen from behind with the rear cover off. Millimetres, generated from the prototype CAD.",
           "sign-proto-bay.png", dpi=150)


def sign_section(P):
    xs = -3.0
    sec = D.section(P, D.rect((-200, -50), (200, 80), "x", xs), (0, 1, 0), (0, 0, 1))
    fig, ax = D.new_fig((-80, 86), (-14, 33), width=14, top=1.2, bottom=0.8)
    mats = D.draw(ax, sec, lw=0.7)
    D.hdim(ax, -S.hh, S.hh, S.depth, S.depth + 4.5, f"{S.h:g}")
    D.vdim(ax, 0, S.depth, S.hh, S.hh + 3.5, f"{S.depth:g}")
    zt = S.pcb_z
    below = [("USB-C socket", (-66.0, zt + 3.0), -70),
             ("tray", (-60.0, zt - 0.8), -50),
             ("display tail", (-53.0, 11.5), -30),
             ("display adapter", (-30.0, zt + 2.5), -10),
             ("charger", (15.0, zt + 4.0), 12),
             ("tray post", (42.0, 9.0), 34),
             ("XIAO, antenna end", (62.0, zt + 2.5), 58)]
    for text, target, x in below:
        D.call(ax, target, (x, -8.5), text, ha="center", va="top")
    above = [("light cavity with the strip on edge", (-65.6, 15.0), -52),
             ("panel", (-24.0, S.z_panel_rear + 0.6), -26),
             ("chassis", (-9.0, S.z_chassis_rear + 0.8), -8),
             ("window", (25.0, S.depth - 1.0), 20),
             ("cavity floor (white)", (65.0, S.z_led_pcb_rear + 0.4), 52)]
    for text, target, x in above:
        D.call(ax, target, (x, 29.0), text, ha="center", va="bottom")
    fig.legend(handles=[D.Patch(facecolor=D.FILL[m], edgecolor=D.INK, label=D.LABEL[m]) for m in mats],
               loc="lower center", ncol=6, frameon=False, fontsize=11)
    D.save(fig, "Door sign prototype: vertical section",
           f"Cut 3 mm left of the centre line, bottom edge at the left, front face up. Millimetres.",
           "sign-proto-section.png", dpi=150)


def sign_light(P):
    """Enlarged section through the light frame at the bottom edge, with the light path drawn on."""
    import proto
    sw, st = proto.BUY.strip
    yo, yi = -S.cav_out[1], -S.cav_in[1]            # cavity walls: outer (towards the edge), inner
    do, di = -S.diff_out[1], -S.diff_in[1]          # diffuser edges
    zf, zd, zt = S.z_cavity_rear, S.z_diffuser_rear, S.depth
    sec = D.section(P, D.rect((-200, -50), (200, 80), "x", LIGHT_CUT_X), (0, 1, 0), (0, 0, 1))
    fig, ax = D.new_fig((-99.0, -41.0), (-1.5, 42.5), width=14, top=1.2, bottom=1.05)
    glow = "#d98200"
    ax.add_patch(Rectangle((yo, zf), yi - yo, zd - zf, fc="#fff3d6", ec="none", zorder=0))
    mats = D.draw(ax, sec, lw=1.1)
    pt = 0.3                                                             # paint, drawn thicker than life
    for y0 in (yo - pt, yi):
        ax.add_patch(Rectangle((y0, zf), pt, zd - zf, fc="white", ec=D.INK, lw=0.5, zorder=5))
    arrow = dict(arrowstyle="-|>", color=glow, lw=1.6, shrinkA=0, shrinkB=0, mutation_scale=13)
    led = (yo + st, zf + sw / 2)
    for hit, out_y in (((yi, zf + 3.3), yo + 2.0), ((yi, zf + 1.2), yo + 3.4)):
        ax.annotate("", hit, led, arrowprops=arrow, zorder=6)
        ax.annotate("", (out_y, zd + 0.1), hit, arrowprops=arrow, zorder=6)
    for y in (do + 1.0, do + 2.5, do + 4.0, do + 5.5):
        for dx in (-0.45, 0.0, 0.45):
            ax.annotate("", (y + dx * 2.0, zt + 2.3), (y, zt + 0.15),
                        arrowprops=dict(arrowstyle="-|>", color=glow, lw=0.9, shrinkA=0, shrinkB=0, mutation_scale=8),
                        zorder=6)
    edge = -S.hh
    D.vdim(ax, zd, zt, edge, edge - 2.6, f"{zt - zd:g} opal", right=False)
    D.vdim(ax, zf, zd, edge, edge - 2.6, f"{zd - zf:g} deep", right=False)
    D.hdim(ax, do, di, zt, zt + 4.3, f"{di - do:g} lit")
    for y in (yo, yi):
        ax.plot([y, y], [zf - 0.9, zf - 3.6], color=D.BLUE, lw=0.6)
    ax.annotate("", (yo, zf - 3.0), (yi, zf - 3.0),
                arrowprops=dict(arrowstyle="<->", color=D.BLUE, lw=1.0, shrinkA=0, shrinkB=0))
    ax.text((yo + yi) / 2, zf - 3.9, f"{yi - yo:g} wide", ha="center", va="top", fontsize=12, color=D.BLUE)
    D.column(ax, -76.5, 40.0, 3.0, [
        ("opal acrylic ring, cut in one piece", (do + 1.0, zt - 1.2)),
        ("sits flush with the face on two 0.75 ledges", (do + 0.35, zd + 0.25)),
        ("cavity walls painted matte white", (yo - pt / 2, zf + 5.5)),
        ("LED strip on edge, LEDs facing inward", (yo + st / 2, zf + 3.0)),
        ("black outer wall, so the edge of the sign stays dark", (edge + 1.6, zf + 4.0)),
    ], "right")
    D.column(ax, -59.0, 40.0, 3.0, [
        ("window, with a black border behind its edge", (di + 4.4, zt - 1.0)),
        ("inner wall keeps the light off the display", (yi + 1.3, zf + 4.4)),
    ], "left")
    D.call(ax, (yi + 1.2, zf - 0.4), (-58.5, zf - 5.0), "white floor closes the cavity")
    ax.text(-57.0, 31.5, "Light path: LED to wall, wall to diffuser.\nNo LED faces the diffuser directly.",
            ha="left", va="top", fontsize=11.5, color=glow)
    keep = ("print_black", "print_white", "opal", "fr4", "pmma", "glass", "al5052", "lipo")
    fig.legend(handles=[D.Patch(facecolor=D.FILL[m], edgecolor=D.INK, label=D.LABEL[m]) for m in mats if m in keep],
               loc="lower center", ncol=4, frameon=False, fontsize=11)
    D.save(fig, "Door sign prototype: light frame, enlarged",
           f"Section through the bottom edge, {abs(LIGHT_CUT_X):g} mm left of centre, front face up. "
           "Paint is drawn thicker than life. Millimetres.",
           "sign-proto-light-frame.png", dpi=150)


def selector_section(P):
    import proto
    th = math.radians(proto.SP.mag_phase + 45.0)      # through a magnet, and through the sensor at 52.5 degrees
    c, s = math.cos(th), math.sin(th)
    fig, ax = D.new_fig((-104, 104), (-17, 47), width=14, top=1.15, bottom=0.05)
    a = D.section(P, [(0, 0, -20), (120, 0, -20), (120, 0, 80), (0, 0, 80)], (-1, 0, 0), (0, 0, 1))
    b = D.section(P, [(0, 0, -20), (120 * c, 120 * s, -20), (120 * c, 120 * s, 80), (0, 0, 80)], (c, s, 0), (0, 0, 1))
    mats = D.draw(ax, a, lw=1.0)
    mats = D.draw(ax, b, lw=1.0, mats=mats)
    ax.plot([0, 0], [-2.5, 37.5], color="#888", lw=0.8, ls=(0, (8, 3, 2, 3)))
    ax.text(-3, 43.2, "cut through the USB-C port", ha="right", fontsize=11.5, color="#444")
    ax.text(3, 43.2, "cut through a magnet and a Hall sensor", ha="left", fontsize=11.5, color="#444")
    D.hdim(ax, -Q.d / 2, Q.d / 2, Q.ring_z1, 38.6, f"Ø{Q.d:g}")
    D.vdim(ax, 0, Q.h, Q.d / 2, Q.d / 2 + 4.0, f"{Q.h:g}", text_y=-2.5)
    sp = proto.SP
    D.column(ax, -54.0, 36.0, 3.6, [
        ("display glass, tap to send", (-10.0, Q.h - 0.4)),
        ("translucent bezel", (-24.0, Q.h - 0.8)),
        ("Round Display board", (-12.0, Q.h - 3.8)),
        ("XIAO in its sockets", (-4.0, 25.0)),
        ("cup, white", (-26.0, 28.0)),
        ("printed ring", (-34.0, 27.0)),
        ("bearing 6810", (-28.7, 15.0)),
        ("USB-C breakout, power only", (-28.0, 3.3)),
        ("foot, same diameter as the base", (-12.0, 1.0)),
    ], "right")
    D.column(ax, 54.0, 36.0, 3.6, [
        ("side-emitting strip, firing up", (24.4, sp.strip_z0 + 2.0)),
        ("Hall sensor against the cup wall", (24.6, sp.mag_z)),
        ("magnet 3 x 2, 1 of 24", (28.2, sp.mag_z)),
        ("cup floor, clamps the inner race", (22.5, 19.3)),
        ("wiring column, Ø40 bore", (22.0, 14.0)),
        ("stator, printed", (30.0, 6.0)),
        ("empty pocket: wires, ballast", (10.0, 5.0)),
    ], "left")
    D.mat_legend(ax, mats, loc="lower center", bbox_to_anchor=(0.5, -0.01), ncol=5)
    D.save(fig, "Desk selector prototype: section",
           "Two half sections joined on the axis. Millimetres, generated from the prototype CAD.",
           "selector-proto-section.png")


def run(sign_parts, selector_parts, out):
    os.makedirs(out, exist_ok=True)
    D.OUT = out
    sign_bay(sign_parts)
    sign_section(sign_parts)
    sign_light(sign_parts)
    selector_section(selector_parts)
