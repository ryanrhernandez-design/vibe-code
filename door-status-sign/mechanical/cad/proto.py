"""Prototype variant: the rev A housings adapted to off-the-shelf boards.

    python3 proto.py [out_dir]

Rev A (build.py) assumes custom circuit boards. This variant keeps the same outside shape and
swaps the insides for parts that can be bought: dev boards on a printed tray, a flexible LED
strip standing on edge in the light cavity, a Seeed Round Display in the selector, 24 small
magnets in place of the moulded magnet ring.

Writes  <out>/stl/*.stl          parts to print
        <out>/dxf/*.dxf          parts to laser cut
        <out>/step/*.step        each unit as an assembly, bought parts included as blocks
        <out>/drawings/*.png     layout and section drawings
        <out>/report.json        masses, sizes, clearances, assumptions

Exits non-zero if two parts interfere or a clearance is below its limit.
"""
import json
import math
import os
import sys
from types import SimpleNamespace as NS

import cadquery as cq

import params
import sign
from build import clearances, interference, mass
from cadlib import bbox, box, cyl, polar, rbox, rring, tube
from params import MATERIALS, SEL as Q, SIGN as S

ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
OUT = ARGS[0] if ARGS else os.path.join(os.path.dirname(__file__), "..", "out", "proto")

MATERIALS.update(
    print_black=dict(rho=1.27, name="Printed PETG, black (solid)"),
    print_white=dict(rho=1.27, name="Printed PETG, white (solid)"),
    print_clear=dict(rho=1.27, name="Printed PETG, natural/translucent (solid)"),
)

# ------------------------------------------------------------------ bought parts
# Sizes of the bought parts, as (x, y, z) in the orientation they are fitted.
# "assumed" entries were not published by the maker: measure the part and edit them here.
BUY = NS(
    # sign
    cell=(60.5, 92.0, 9.9),          # Jauch LP906090JH with PCM, maximum sizes from its listing
    usb_board=(20.4, 14.2, 1.6),     # Adafruit 4090; 1.6 board thickness assumed
    usb=(8.94, 7.35, 3.26),          # USB-C receptacle body
    despi=(22.0, 41.0, 4.0),         # Good Display DESPI-C02; 4.0 height assumed (header removed)
    charger=(33.0, 38.1, 8.0),       # Adafruit 4755; 8.0 height assumed (DC jack removed if taller)
    switch=(15.2, 15.2, 2.5),        # Pololu 2810
    xiao=(17.8, 21.0, 4.5),          # Seeed XIAO nRF52840; 4.5 height assumed
    tape=1.0,                        # double-sided foam tape under each board
    strip=(4.0, 1.3),                # WS2812C-2020 strip: width, thickness over the LEDs (assumed)
    # selector
    glass_d=43.0, glass_t=0.95,      # Round Display cover glass
    lcd_d=38.0, module_t=3.05,       # LCD under the glass (diameter assumed), glass top to board
    rd_pcb_d=39.0, rd_pcb_t=1.6,     # Round Display board; thickness assumed
    rd_stack=8.5,                    # sockets plus XIAO below the board: assumed, measure it
    hall=(1.52, 4.0, 3.15),          # DRV5011 in TO-92: thickness, width, body height
    side_strip=(4.0, 2.25),          # SK6812 side-emitting strip: width, thickness over the LEDs (assumed)
    magnet=(3.0, 2.0),               # disc magnet: diameter, length
    plunger_len=6.0,                 # Misumi BPK4; a standard M4 x 9 plunger also fits
)

# ------------------------------------------------------------------ sign
SIGN_PROTO = dict(
    chassis_t=1.6, bay_d=12.9,       # 0.063 in sheet
    gasket_t=0.0, foam_t=0.8,        # one 0.8 foam sheet behind the panel, panel straight on the web
    diffuser_t=3.0, cavity_d=6.0,    # stock opal sheet is 3.0
    boss_d=7.5, insert_d=4.0, insert_depth=6.5,   # M2.5 heat-set insert, 4.6 outside, 5.7 long
    cboss_pilot=1.7,                 # M2 screw cuts its own thread
    pcb_z=4.6,                       # plane the USB-C breakout sits on (top of the tray)
    usb_open=(12.8, 7.0),            # passes the plug's moulding, so the socket depth is not critical
    cell=BUY.cell,
)
TRAY = NS(hw=23.0, y0=-69.6, y1=69.6, z0=3.0, post_d=6.0, post_xy=[(20.0, -51.5), (-20.0, -51.5), (20.0, 42.0), (-20.0, 42.0)],
          bump_d=5.0, bump_gap=0.2)
WIRE_SLOT = (8.0, 16.0)             # x range of the strip's wire slot through the cavity floor
TAIL_BEND_R = 1.6


def apply_sign():
    for k, v in SIGN_PROTO.items():
        setattr(S, k, v)
    params.derive_sign(S)


def _tray():
    t = box(-TRAY.hw, TRAY.hw, TRAY.y0, TRAY.y1, TRAY.z0, S.pcb_z)
    for x, y in TRAY.post_xy:
        t = t.union(cyl(TRAY.post_d / 2, S.pcb_z, S.z_chassis_rear, x, y))
    return t


def _cover():
    """Rev A rear cover plus four low pads under the tray's posts. The pads stop the tray being
    pushed back; they are on the cover, not the tray, so both parts print flat with no supports."""
    c = sign._cover()
    for x, y in TRAY.post_xy:
        c = c.union(cyl(TRAY.bump_d / 2, S.z_cover_top, TRAY.z0 - TRAY.bump_gap, x, y))
    return c


def _cavity_floor():
    out = (S.bay[0] - 0.2, S.bay[1] - 0.2, S.bay[2] - 0.2)
    inn = (out[0] - S.led_pcb_w, out[1] - S.led_pcb_w, out[2] - S.led_pcb_w)
    f = rring(out, inn, S.z_led_pcb_rear, S.z_cavity_rear)
    return f.cut(box(WIRE_SLOT[0], WIRE_SLOT[1], -S.cav_out[1] + 1.2, -S.cav_in[1] - 0.8,
                     S.z_led_pcb_rear, S.z_cavity_rear))


def _on_tray(size, x0, y0):
    """A board lying on the tray on foam tape, with its lower-left corner at (x0, y0)."""
    w, d, h = size
    z = S.pcb_z + BUY.tape
    return box(x0, x0 + w, y0, y0 + d, z, z + h)


def tail_path():
    """Centre line of the display tail in the y-z plane, and its length."""
    z_top = (S.z_panel_rear + S.z_panel_front) / 2
    z_low = z_top - 2 * TAIL_BEND_R
    pts = [(S.glass_bottom - 0.05, z_top)]
    for i in range(1, 13):                      # U-bend below the glass edge
        a = math.pi * i / 12
        pts.append((S.glass_bottom - TAIL_BEND_R * math.sin(a), z_top - TAIL_BEND_R * (1 - math.cos(a))))
    pts.append((S.glass_bottom + 1.0, z_low))
    zc = S.pcb_z + BUY.tape + BUY.despi[2] + 0.6  # passes just over the adapter board's connector end
    pts.append((DESPI_Y0, zc))
    length = sum(math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1)) + TAIL_IN_CONNECTOR
    return pts, length


DESPI_Y0 = -49.0
TAIL_IN_CONNECTOR = 3.0              # length of tail inside the adapter's connector


def _tail(pts):
    """Thin ribbon along the path: offset each point along the path's normal."""
    t = 0.3
    left, right = [], []
    for i, (y, z) in enumerate(pts):
        y0, z0 = pts[max(i - 1, 0)]
        y1, z1 = pts[min(i + 1, len(pts) - 1)]
        d = math.hypot(y1 - y0, z1 - z0)
        ny, nz = -(z1 - z0) / d, (y1 - y0) / d
        left.append((y + ny * t / 2, z + nz * t / 2))
        right.append((y - ny * t / 2, z - nz * t / 2))
    return (cq.Workplane("YZ").workplane(offset=S.fpc_x - S.fpc_w / 2).polyline(left + right[::-1]).close()
            .extrude(S.fpc_w))


def build_sign():
    apply_sign()
    P = {}

    def add(name, shape, mat, make, mass_g=None, note=""):
        P[name] = dict(shape=shape, mat=mat, make=make, mass_g=mass_g, note=note, group="", explode=0)

    add("frame", sign._frame(), "print_black", "print", note="housing; print front face down")
    add("rear_cover", _cover(), "print_black", "print",
        note="rear cover with keyholes and four pads under the tray; print outer face down")
    add("cavity_floor", _cavity_floor(), "print_white", "print",
        note="closes the back of the light cavity (takes the place of the LED board); white, glued in")
    add("tray", _tray(), "print_black", "print",
        note="carries the boards (takes the place of the main board); posts taped to the chassis; print plate down")

    g = S.window_gap
    add("window", rbox(S.pocket[0] - g, S.pocket[1] - g, S.pocket[2] - g, S.z_window_rear, S.depth),
        "pmma", "cut", note="2.0 clear acrylic; anti-glare film on the front, black mask on the rear")
    c = 0.1
    add("diffuser",
        rring((S.diff_out[0] - c, S.diff_out[1] - c, S.diff_out[2] - c),
              (S.diff_in[0] + c, S.diff_in[1] + c, S.diff_in[2] + c), S.z_diffuser_rear, S.depth),
        "opal", "cut", note="3.0 opal acrylic ring")
    add("chassis", sign._chassis(), "al5052", "cut", note="0.063 in (1.6) 5052 aluminium")

    sw, st = BUY.strip
    add("led_strip", rring(S.cav_out, (S.cav_out[0] - st, S.cav_out[1] - st, S.cav_out[2] - st),
                           S.z_cavity_rear, S.z_cavity_rear + sw),
        "fr4", "buy", mass_g=3.0, note="LED strip on edge against the outer wall of the cavity, LEDs facing inward")

    gw = (S.glass_w / 2, S.glass_h / 2)
    add("panel", box(-gw[0], gw[0], S.glass_bottom, S.glass_top, S.z_panel_rear, S.z_panel_front),
        "glass", "buy", mass_g=S.panel_mass_g, note="GDEY075T7 e-paper panel")
    pts, tail_len = tail_path()
    add("panel_tail", _tail(pts), "part", "buy", mass_g=0.3, note="display tail, 24 long")
    add("foam", box(-84.0, 84.0, S.glass_bottom + 2.6, S.glass_top - 1.0, S.z_chassis_front, S.z_panel_rear),
        "foam", "buy", note="0.8 foam sheet behind the panel")

    cx, cy = S.cboss_xy
    scr = None
    zt = S.z_chassis_rear - 0.1
    for sx in (1, -1):
        for sy in (1, -1):
            w = cyl(S.cwasher_d / 2, zt - S.cwasher_t, zt, sx * cx, sy * cy)
            w = w.union(cyl(S.chead_d / 2, zt - S.cwasher_t - S.chead_h, zt - S.cwasher_t, sx * cx, sy * cy))
            scr = w if scr is None else scr.union(w)
    add("chassis_screws", scr, "steel", "buy", note="4 M2 x 6 screws with 6 mm washers")

    cw, ch, ct = S.cell
    z1 = S.z_chassis_rear - S.cell_tape
    for i, sx in enumerate((-1, 1)):
        add(f"cell_{i + 1}", rbox(cw / 2, ch / 2, 2.0, z1 - ct, z1, cx=sx * S.cell_x),
            "lipo", "buy", note="6 Ah Li-polymer cell with protection board")

    ub, us = BUY.usb_board, BUY.usb
    y0 = -S.bay[1] + 0.3
    add("usb_board", box(-ub[0] / 2, ub[0] / 2, y0, y0 + ub[1], S.pcb_z, S.pcb_z + ub[2]), "fr4", "buy",
        note="USB-C breakout, power only")
    zt = S.pcb_z + ub[2]
    add("usb_c", box(-us[0] / 2, us[0] / 2, y0, y0 + us[1], zt, zt + us[2]).edges("|Y").fillet(1.25),
        "steel", "buy", mass_g=0.5, note="USB-C socket, bottom edge")
    add("despi", _on_tray(BUY.despi, S.fpc_x - BUY.despi[0] / 2, DESPI_Y0), "fr4", "buy",
        note="display adapter DESPI-C02, connector end down")
    add("load_switch", _on_tray(BUY.switch, 6.5, -42.0), "fr4", "buy", note="switch for the strip's supply")
    add("charger", _on_tray(BUY.charger, -BUY.charger[0] / 2, -3.0), "fr4", "buy", note="charger with power path")
    xo = BUY.xiao
    add("xiao", _on_tray(xo, -xo[0] / 2, S.bay[1] - 0.6 - xo[1]), "fr4", "buy",
        note="XIAO nRF52840, antenna end at the top")
    S.tail_len = tail_len
    return P


SIGN_CLEAR = [
    ("cell_1", "rear_cover", 0.7, "cell to rear cover (swell allowance)"),
    ("cell_1", "tray", 0.5, "cell to tray"),
    ("cell_2", "chassis_screws", 1.5, "cell to chassis clamp screws"),
    ("tray", "rear_cover", 0.15, "cover pads to tray"),
    ("charger", "chassis", 1.0, "tallest board to chassis"),
    ("despi", "tray", 0.9, "adapter board on its tape"),
    ("despi", "load_switch", 0.5, "adapter board to switch"),
    ("despi", "usb_board", 4.0, "room for the display tail to come down"),
    ("xiao", "cavity_floor", 1.0, "XIAO to the cavity floor"),
    ("xiao", "frame", 0.5, "XIAO to the top wall"),
    ("xiao", "chassis", 4.0, "XIAO to chassis"),
    ("usb_c", "frame", 0.05, "USB-C socket to the wall"),
    ("led_strip", "diffuser", 1.5, "strip edge to diffuser"),
    ("window", "panel", 0.9, "window to panel face"),
    ("chassis", "frame", 0.15, "chassis to frame"),
    ("panel_tail", "usb_c", 2.0, "display tail to USB-C socket"),
    ("panel_tail", "despi", 0.3, "display tail over the adapter board"),
]

# ------------------------------------------------------------------ selector
SEL_PROTO = dict(
    col_d=49.9, cup_hole_d=36.0, plunger_len=BUY.plunger_len,
    base_z0=2.0, foot_recess=0.0, foot_d=76.0,   # flat underside, so the base prints without supports
)
SP = NS(
    seat_d=65.1,                      # bearing seat in the ring, glued
    relief_d=60.2, relief_z1=21.0,    # clears the bearing's inner race and seal
    mag_bore=54.5, mag_z=23.5, mag_z1=25.6, mag_phase=3.75, pocket_d=3.15, pocket_depth=2.15,
    top_bore=54.0,
    flutes=72, flute_r=1.0, flute_c=40.4, flute_z=(14.8, 29.8),
    usb_pocket=(20.2, 35.2, 10.5, 7.8), usb_board_z=2.5, usb_open=(13.5, 7.2),
    foot_screw_r=28.0, foot_screw_deg=(60, 180, 300),
    hall_deg=(15.0, 52.5), hall_r1=25.40, guide_r0=23.6, guide_z1=25.2, seat_z=21.9,
    strip_z0=25.6,
    bezel_od=52.8, skirt=(24.6, 25.4, 30.2), groove=(22.3, 24.6, 32.9), ledge_r=20.0, ledge_z=33.0,
    recess_d=43.4,
)
PLUNGER_DEG = (90, 270)
CUP_SCREW_DEG = (90, 210, 330)


def apply_sel():
    for k, v in SEL_PROTO.items():
        setattr(Q, k, v)
    params.derive_sel(Q)


def _polar_box(r0, r1, t0, t1, z0, z1, deg):
    """Box from radius r0 to r1 and tangential offset t0 to t1, at angle deg."""
    b = (cq.Workplane("XY").workplane(offset=z0).center((r0 + r1) / 2, (t0 + t1) / 2)
         .rect(abs(r1 - r0), abs(t1 - t0)).extrude(z1 - z0))
    return b.rotate((0, 0, 0), (0, 0, 1), deg)


def _radial_cyl(r0, r1, d, z, deg):
    c = cq.Workplane("YZ").workplane(offset=r0).center(0, z).circle(d / 2).extrude(r1 - r0)
    return c.rotate((0, 0, 0), (0, 0, 1), deg)


def _stator():
    s = cyl(Q.base_d / 2, Q.base_z0, Q.base_z1)
    s = s.faces("<Z").edges().chamfer(0.4)
    s = s.union(cyl(Q.boss_d / 2, Q.base_z1, Q.boss_z1))
    s = s.union(cyl(Q.col_d / 2, Q.boss_z1, Q.col_z1))
    z_floor = Q.base_z0 + Q.foot_recess
    s = s.cut(cyl(Q.batt_pocket_d / 2, z_floor, Q.batt_pocket_z1))          # empty: room for wires and ballast
    s = s.cut(cyl(Q.col_bore / 2, Q.batt_pocket_z1, Q.col_z1))
    x0, x1, hy, z1 = SP.usb_pocket
    s = s.cut(box(x0, x1, -hy, hy, z_floor, z1))                            # USB-C breakout, fitted from below
    uz = SP.usb_board_z + BUY.usb_board[2] + BUY.usb[2] / 2
    ow, oh = SP.usb_open
    s = s.cut(box(x1 - 0.2, Q.base_d / 2 + 1, -ow / 2, ow / 2, uz - oh / 2, uz + oh / 2).edges("|X").fillet(1.5))
    for deg in PLUNGER_DEG:
        x, y = polar(Q.dimple_r, deg)
        s = s.cut(cyl(1.7, z_floor, Q.base_z1, x, y))                       # 3.4 hole, tap M4
    for deg in CUP_SCREW_DEG:
        x, y = polar(Q.cup_screw_r, deg)
        s = s.cut(cyl(0.8, Q.col_z1 - 5.0, Q.col_z1, x, y))
    for deg in SP.foot_screw_deg:
        x, y = polar(SP.foot_screw_r, deg)
        s = s.cut(cyl(0.85, z_floor, z_floor + 5.0, x, y))
    return s


def _ring():
    prof = [(SP.seat_d / 2, Q.ring_z0), (Q.d / 2, Q.ring_z0), (Q.d / 2, Q.ring_z1),
            (SP.top_bore / 2, Q.ring_z1), (SP.top_bore / 2, SP.mag_z1),
            (SP.mag_bore / 2, SP.mag_z1), (SP.mag_bore / 2, SP.relief_z1),
            (SP.relief_d / 2, SP.relief_z1), (SP.relief_d / 2, Q.col_z1),
            (SP.seat_d / 2, Q.col_z1)]
    r = cq.Workplane("XZ").polyline(prof).close().revolve(360, (0, 0, 0), (0, 1, 0))
    r = r.faces(">Z").edges("%CIRCLE").edges(cq.selectors.RadiusNthSelector(1)).fillet(Q.ring_top_fillet)
    r = r.faces("<Z").edges("%CIRCLE").edges(cq.selectors.RadiusNthSelector(1)).chamfer(Q.ring_bottom_chamfer)
    r = r.faces(">Z").edges("%CIRCLE").edges(cq.selectors.RadiusNthSelector(0)).chamfer(0.3)
    cone = (cq.Workplane("XY").workplane(offset=Q.ring_z0).center(Q.dimple_r, 0)
            .circle(Q.dimple_base_r).workplane(offset=Q.dimple_depth).circle(0.05).loft(combine=True))
    step = 360 / Q.detents
    for i in range(Q.detents):
        r = r.cut(cone.rotate((0, 0, 0), (0, 0, 1), i * step))
        # magnet pocket, opening into the bore; SP.mag_phase puts the rest positions between sensor edges
        r = r.cut(_radial_cyl(SP.mag_bore / 2 - 0.3, SP.mag_bore / 2 + SP.pocket_depth, SP.pocket_d, SP.mag_z,
                              i * step + SP.mag_phase))
    z0, z1 = SP.flute_z
    flutes = (cq.Workplane("XY").workplane(offset=z0).polarArray(SP.flute_c, 0, 360, SP.flutes)
              .circle(SP.flute_r).extrude(z1 - z0))
    return r.cut(flutes)


def _cup():
    c = tube(Q.cup_od / 2, Q.cup_hole_d / 2, Q.col_z1, Q.cup_floor_z1)
    c = c.union(tube(Q.cup_od / 2, Q.cup_id / 2, Q.cup_floor_z1, Q.cup_top))
    for deg in CUP_SCREW_DEG:
        x, y = polar(Q.cup_screw_r, deg)
        c = c.cut(cyl(1.1, Q.col_z1, Q.cup_floor_z1, x, y))
    hw = BUY.hall[1] / 2 + 0.15          # half width of the slot the sensor body sits in
    lw = 1.65                            # half width of the slot for its three leads
    wall = Q.cup_id / 2 + 0.1
    for deg in SP.hall_deg:
        for sgn in (1, -1):
            c = c.union(_polar_box(SP.guide_r0, wall, sgn * hw, sgn * (hw + 1.2), Q.cup_floor_z1, SP.guide_z1, deg))
            c = c.union(_polar_box(SP.guide_r0, wall, sgn * lw, sgn * hw, Q.cup_floor_z1, SP.seat_z, deg))
    return c.intersect(cyl(Q.cup_od / 2, Q.col_z1, Q.cup_top))


def _bezel():
    s0, s1, sz = SP.skirt
    g0, g1, gz = SP.groove
    ro, top = SP.bezel_od / 2, Q.h
    prof = [(SP.ledge_r, Q.cup_top), (g0, Q.cup_top), (g0, gz), (g1, gz), (s0, sz), (s1, sz), (s1, Q.cup_top),
            (ro, Q.cup_top), (ro, top), (SP.recess_d / 2, top), (SP.recess_d / 2, SP.ledge_z), (SP.ledge_r, SP.ledge_z)]
    assert g1 == s0
    b = cq.Workplane("XZ").polyline(prof).close().revolve(360, (0, 0, 0), (0, 1, 0))
    return b.faces(">Z").edges("%CIRCLE").edges(cq.selectors.RadiusNthSelector(1)).chamfer(0.3)


def _foot():
    f = cyl(Q.foot_d / 2, 0, Q.foot_t).faces("<Z").edges().chamfer(0.4)
    for deg in SP.foot_screw_deg:
        x, y = polar(SP.foot_screw_r, deg)
        f = f.cut(cyl(1.2, 0, Q.foot_t, x, y)).cut(cyl(2.2, 0, 1.0, x, y))
    for deg in PLUNGER_DEG:
        x, y = polar(Q.dimple_r, deg)
        f = f.cut(cyl(2.5, 0, Q.foot_t, x, y))                              # reach the plungers with the foot on
    return f


def build_selector():
    apply_sel()
    P = {}

    def add(name, shape, mat, make, mass_g=None, note=""):
        P[name] = dict(shape=shape, mat=mat, make=make, mass_g=mass_g, note=note, group="", explode=0)

    add("foot", _foot(), "print_black", "print", note="closes the base, same diameter; add stick-on rubber feet")
    add("stator", _stator(), "print_black", "print", note="base, bearing seat and wiring column")
    add("ring", _ring(), "print_black", "print", note="rotating ring with 24 magnet pockets; print top face down")
    add("cup", _cup(), "print_white", "print", note="head: clamps the bearing, holds the two Hall sensors and the strip")
    add("bezel", _bezel(), "print_clear", "print",
        note="translucent top ring: seats the display glass and spreads the light; print top face down")

    add("bearing", tube(Q.brg_od / 2, Q.brg_id / 2, Q.boss_z1, Q.col_z1), "bearing", "buy",
        mass_g=Q.brg_mass_g, note="6810-2RS, 50 x 65 x 7")
    md, ml = BUY.magnet
    mg = None
    for i in range(Q.detents):
        m = _radial_cyl(SP.mag_bore / 2, SP.mag_bore / 2 + ml, md, SP.mag_z, i * 360 / Q.detents + SP.mag_phase)
        mg = m if mg is None else mg.union(m)
    add("magnets", mg, "ndfeb", "buy", note="24 disc magnets, 3 x 2, poles alternating")
    pl = None
    for deg in PLUNGER_DEG:
        x, y = polar(Q.dimple_r, deg)
        # drawn at the thread's root diameter: the thread itself cuts into the tapped hole
        b = cyl(1.65, Q.plunger_top - Q.plunger_len, Q.plunger_top, x, y)
        zc = Q.ring_z0 + Q.dimple_depth - 0.02 - Q.ball_d / 2
        b = b.union(cq.Workplane("XY").sphere(Q.ball_d / 2).translate((x, y, zc)))
        pl = b if pl is None else pl.union(b)
    add("plungers", pl, "steel", "buy", note="2 M4 spring ball plungers, in holes tapped M4")

    ub, us = BUY.usb_board, BUY.usb
    x1 = SP.usb_pocket[1] - 0.2
    zb = SP.usb_board_z
    add("usb_board", box(x1 - ub[1], x1, -ub[0] / 2, ub[0] / 2, zb, zb + ub[2]), "fr4", "buy",
        note="USB-C breakout, power only, on 0.5 tape on the foot")
    add("usb_c", box(x1 - us[1], x1, -us[0] / 2, us[0] / 2, zb + ub[2], zb + ub[2] + us[2]).edges("|X").fillet(1.25),
        "steel", "buy", mass_g=0.5, note="USB-C socket, rear")

    top = Q.h
    z_lip = top - BUY.glass_t
    z_board = top - BUY.module_t
    d = cyl(BUY.glass_d / 2, z_lip, top)
    d = d.union(cyl(BUY.lcd_d / 2, z_board, z_lip))
    d = d.union(cyl(BUY.rd_pcb_d / 2, z_board - BUY.rd_pcb_t, z_board))
    xo = BUY.xiao
    zx = z_board - BUY.rd_pcb_t
    d = d.union(box(-xo[0] / 2, xo[0] / 2, -xo[1] / 2, xo[1] / 2, zx - BUY.rd_stack, zx))
    add("display", d, "lcd", "buy", mass_g=18.0, note="Seeed Round Display with the XIAO plugged in underneath")

    ht, hwid, hh = BUY.hall
    hl = None
    for deg in SP.hall_deg:
        b = _polar_box(SP.hall_r1 - ht, SP.hall_r1, -hwid / 2, hwid / 2, SP.seat_z + 0.05, SP.seat_z + 0.05 + hh, deg)
        hl = b if hl is None else hl.union(b)
    add("hall_sensors", hl, "part", "buy", mass_g=0.4, note="2 Hall latches in TO-92, flat against the cup wall")
    sw, st = BUY.side_strip
    ro = Q.cup_id / 2 - 0.05
    add("led_strip", tube(ro, ro - st, SP.strip_z0, SP.strip_z0 + sw), "fr4", "buy", mass_g=1.5,
        note="side-emitting strip round the inside of the cup, emitting upward")
    return P


SEL_CLEAR = [
    ("ring", "stator", 0.45, "shadow gap, ring to base"),
    ("ring", "cup", 0.45, "ring bore to cup"),
    ("ring", "bezel", 0.5, "ring bore to bezel"),
    ("magnets", "cup", 0.6, "magnets to cup"),
    ("magnets", "bearing", 3.0, "magnets to bearing"),
    ("magnets", "hall_sensors", 1.5, "magnet face to sensor body"),
    ("hall_sensors", "led_strip", 0.3, "sensors to strip"),
    ("led_strip", "bezel", 0.4, "strip to bezel skirt"),
    ("led_strip", "display", 1.5, "strip LEDs to display board"),
    ("display", "cup", 0.5, "display stack to cup"),
    ("display", "bezel", 0.04, "glass in its recess"),
    ("usb_c", "stator", 0.05, "USB-C socket in its pocket"),
    ("usb_board", "foot", 0.4, "tape under the USB-C breakout"),
    ("plungers", "foot", 0.3, "plungers to foot"),
]


# ------------------------------------------------------------------ output
PRINT_INSTEAD = ("diffuser", "chassis")   # cut parts that can be printed instead; the window cannot
MOCKUP = NS(x0=-5.0, leg=45.0, floor=1.0)  # light-channel test piece: one corner and 110 mm of the bottom edge


def light_mockup():
    """Test piece for the light frame: the real cavity section round one corner, open on top.
    The walls stop where the diffuser's rear face sits, so an uncut 3.0 opal sheet laid on top
    is at the real distance from the strip. Print floor down in white, or paint the inside white."""
    z0, z1 = S.z_cavity_rear - MOCKUP.floor, S.z_diffuser_rear
    m = rring((S.hw, S.hh, S.r), S.pocket, z0, z1).cut(rring(S.cav_out, S.cav_in, S.z_cavity_rear, z1))
    return m.intersect(box(MOCKUP.x0, S.hw, -S.hh, -S.hh + MOCKUP.leg, z0, z1))


def export(unit, parts):
    for sub in ("stl", "step", "dxf"):
        os.makedirs(f"{OUT}/{sub}", exist_ok=True)
    assy = cq.Assembly(name=f"{unit}_prototype")
    for name, p in parts.items():
        assy.add(p["shape"], name=name)
        if p["make"] == "print":
            cq.exporters.export(p["shape"], f"{OUT}/stl/{unit}-{name}.stl", tolerance=0.02, angularTolerance=0.1)
        if name in PRINT_INSTEAD:
            # untested alternative for people without laser cutting: the same shape as a print
            cq.exporters.export(p["shape"], f"{OUT}/stl/alt-{unit}-{name}.stl", tolerance=0.02, angularTolerance=0.1)
        if p["make"] == "cut" or name == "cavity_floor":
            b = bbox(p["shape"])
            outline = cq.Workplane("XY").add(p["shape"].val()).section((b[4] + b[5]) / 2)
            cq.exporters.export(outline, f"{OUT}/dxf/{unit}-{name}.dxf")
    assy.export(f"{OUT}/step/{unit}-prototype-assembly.step")


def report(unit, parts, wanted, envelope):
    rows = []
    for n, p in parts.items():
        b = bbox(p["shape"])
        rows.append(dict(name=n, make=p["make"], material=MATERIALS[p["mat"]]["name"], mass_g=round(mass(p), 1),
                         size_mm=[round(b[1] - b[0], 2), round(b[3] - b[2], 2), round(b[5] - b[4], 2)], note=p["note"]))
    allb = [bbox(p["shape"]) for p in parts.values()]
    env = [round(max(b[i] for b in allb) - min(b[i - 1] for b in allb), 2) for i in (1, 3, 5)]
    return dict(unit=unit, envelope_mm=env, envelope_expected=envelope,
                mass_total_g=round(sum(r["mass_g"] for r in rows), 0), parts=rows,
                interference=interference(parts), clearances=clearances(parts, wanted))


def main():
    sg = build_sign()
    sl = build_selector()
    rep = dict(
        sign=report("sign", sg, SIGN_CLEAR, [S.w, S.h, S.depth]),
        selector=report("selector", sl, SEL_CLEAR, [Q.d, Q.d, Q.h]),
        bought_part_sizes={k: v for k, v in vars(BUY).items()},
    )
    # the display tail is 24 long; leave slack for the connector and the bend
    slack = S.fpc_len - S.tail_len
    rep["sign"]["clearances"].append(dict(a="panel_tail", b="despi", need=2.0, got=round(slack, 2), ok=bool(slack >= 2.0),
                                          what="display tail length to spare"))
    sw_, st_ = BUY.strip
    c = (S.cav_out[0] - 0.2, S.cav_out[1] - 0.2, S.cav_out[2] - 0.2)
    strip_len = 4 * (c[0] - c[2]) + 4 * (c[1] - c[2]) + 2 * math.pi * c[2]
    rep["sign"]["strip_length_mm"] = round(strip_len, 0)
    rep["sign"]["strip_leds_at_5mm"] = int(strip_len // 5)
    ring_len = 2 * math.pi * (Q.cup_id / 2 - 0.2)
    rep["selector"]["strip_length_mm"] = round(ring_len, 0)
    rep["selector"]["strip_leds_at_6_94mm"] = int(ring_len // (1000 / 144))
    export("sign", sg)
    export("selector", sl)
    cq.exporters.export(light_mockup(), f"{OUT}/stl/mockup-light-channel.stl", tolerance=0.02, angularTolerance=0.1)
    json.dump(rep, open(f"{OUT}/report.json", "w"), indent=1)

    bad = 0
    for unit in ("sign", "selector"):
        r = rep[unit]
        print(f"\n== {unit} prototype: envelope {r['envelope_mm']} (expected {r['envelope_expected']}), "
              f"mass {r['mass_total_g']:.0f} g")
        if r["envelope_mm"] != [round(v, 2) for v in r["envelope_expected"]]:
            bad += 1
            print("   FAIL envelope")
        for p in r["parts"]:
            print(f"   {p['make']:5s} {p['name']:15s} {p['mass_g']:7.1f} g  {p['size_mm']}")
        print("   interference:", r["interference"] or "none")
        bad += len(r["interference"])
        for c in r["clearances"]:
            flag = "ok  " if c["ok"] else "FAIL"
            bad += 0 if c["ok"] else 1
            print(f"   {flag} {c['got']:6.2f} >= {c['need']:<5} {c['what']}")
        print(f"   strip: {r['strip_length_mm']:.0f} mm")
    print("\nRESULT:", "all checks pass" if bad == 0 else f"{bad} problem(s)")
    return sg, sl, bad


if __name__ == "__main__":
    sg, sl, bad = main()
    if "--no-drawings" not in sys.argv:
        import proto_drawings
        proto_drawings.run(sg, sl, f"{OUT}/drawings")
    sys.exit(1 if bad else 0)
