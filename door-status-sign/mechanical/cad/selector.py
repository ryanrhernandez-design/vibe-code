"""Desk selector: parametric CadQuery model. build() returns {name: part dict}."""
import cadquery as cq

from cadlib import box, cyl, polar, rot_box, tube
from params import SEL as Q

CUP_SCREW_DEG = (90, 210, 330)
PCB_POST_DEG = (30, 150, 270)
SWITCH_DEG = (90, 210, 330)
HOOK_DEG = (30, 150, 270)
PLUNGER_DEG = (90, 270)
USB_DEG = 0            # rear of the puck


def _stator():
    s = cyl(Q.base_d / 2, Q.base_z0, Q.base_z1)
    s = s.faces("<Z").edges().chamfer(0.4)
    s = s.union(cyl(Q.boss_d / 2, Q.base_z1, Q.boss_z1))
    s = s.union(cyl(Q.col_d / 2, Q.boss_z1, Q.col_z1))
    z_floor = Q.base_z0 + Q.foot_recess
    s = s.cut(cyl(Q.foot_d / 2 + 0.2, Q.base_z0, z_floor))                 # foot recess
    s = s.cut(cyl(Q.batt_pocket_d / 2, z_floor, Q.batt_pocket_z1))          # battery pocket
    s = s.cut(cyl(Q.col_bore / 2, Q.batt_pocket_z1, Q.col_z1))              # wiring bore
    s = s.cut(box(Q.usb_slot_x0, Q.usb_slot_x1, -Q.usb_slot_w / 2, Q.usb_slot_w / 2,
                  z_floor, Q.usb_slot_z1))                                  # USB board slot
    uz = Q.usb_slot_z1 - Q.usb_board[2] - Q.usb[2] / 2
    s = s.cut(box(Q.usb_slot_x1 - 0.5, Q.base_d / 2 + 1, -Q.usb_open[0] / 2, Q.usb_open[0] / 2,
                  uz - Q.usb_open[1] / 2, uz + Q.usb_open[1] / 2).edges("|X").fillet(1.2))
    for deg in PLUNGER_DEG:
        x, y = polar(Q.dimple_r, deg)
        s = s.cut(cyl(Q.plunger_d / 2, z_floor, Q.base_z1, x, y))
    for deg in CUP_SCREW_DEG:
        x, y = polar(Q.cup_screw_r, deg)
        s = s.cut(cyl(0.8, Q.col_z1 - 5.0, Q.col_z1, x, y))
    return s


def _ring():
    prof = [(Q.brg_od / 2, Q.ring_z0), (Q.d / 2, Q.ring_z0), (Q.d / 2, Q.ring_z1),
            (Q.ring_bore_top / 2, Q.ring_z1), (Q.ring_bore_top / 2, Q.ring_step_z),
            (Q.ring_bore_mag / 2, Q.ring_step_z), (Q.ring_bore_mag / 2, Q.col_z1),
            (Q.brg_od / 2, Q.col_z1)]
    r = cq.Workplane("XZ").polyline(prof).close().revolve(360, (0, 0, 0), (0, 1, 0))
    r = r.faces(">Z").edges("%CIRCLE").edges(cq.selectors.RadiusNthSelector(1)).fillet(Q.ring_top_fillet)
    r = r.faces("<Z").edges("%CIRCLE").edges(cq.selectors.RadiusNthSelector(1)).chamfer(Q.ring_bottom_chamfer)
    r = r.faces(">Z").edges("%CIRCLE").edges(cq.selectors.RadiusNthSelector(0)).chamfer(0.3)
    cone = (cq.Workplane("XY").workplane(offset=Q.ring_z0).center(Q.dimple_r, 0)
            .circle(Q.dimple_base_r).workplane(offset=Q.dimple_depth).circle(0.05).loft(combine=True))
    for i in range(Q.detents):
        r = r.cut(cone.rotate((0, 0, 0), (0, 0, 1), i * 360 / Q.detents))
    return r


def _cup():
    c = tube(Q.cup_od / 2, Q.cup_hole_d / 2, Q.col_z1, Q.cup_floor_z1)
    c = c.union(tube(Q.cup_od / 2, Q.cup_id / 2, Q.cup_floor_z1, Q.cup_top))
    for deg in CUP_SCREW_DEG:
        x, y = polar(Q.cup_screw_r, deg)
        c = c.cut(cyl(1.1, Q.col_z1, Q.cup_floor_z1, x, y))
    for deg in PCB_POST_DEG:
        x, y = polar(Q.pcb_post_r, deg)
        c = c.union(cyl(Q.pcb_post_d / 2, Q.cup_floor_z1, Q.pcb_z0, x, y))
    return c


def _cap():
    c = cyl(Q.cap_d / 2, Q.cap_z0, Q.cap_z1)
    for deg in SWITCH_DEG:
        x, y = polar(Q.sw_r, deg)
        c = c.union(cyl(Q.cap_post_d / 2, Q.sw_z1, Q.cap_z0, x, y))
    tip_z1 = Q.pipe_flange_z0 - 0.05
    for deg in HOOK_DEG:
        r_mid = (Q.hook_r_in + Q.hook_r_out) / 2
        c = c.union(rot_box(Q.hook_r_out - Q.hook_r_in, Q.hook_w, tip_z1 - Q.hook_tip_t, Q.cap_z0, r_mid, deg))
        c = c.union(rot_box(Q.hook_tip_r - Q.hook_r_in, Q.hook_w, tip_z1 - Q.hook_tip_t, tip_z1,
                            (Q.hook_r_in + Q.hook_tip_r) / 2, deg))
    return c


def build():
    P = {}

    def add(name, shape, mat, group, explode, mass_g=None, note=""):
        P[name] = dict(shape=shape, mat=mat, group=group, explode=explode, mass_g=mass_g, note=note)

    foot = cyl(Q.foot_d / 2, 0, Q.foot_t)
    add("foot", foot, "steel", "base", -16, mass_g=40.0,
        note="1.2 mm stainless plate faced with 0.8 mm silicone; closes the battery pocket")
    add("stator", _stator(), "al6061", "base", 0, note="one-piece base, bearing seat and wiring column")
    cw, ch, ct = Q.cell
    add("cell", box(-cw / 2, cw / 2, -ch / 2, ch / 2, 2.4, 2.4 + ct), "lipo", "base", -9, mass_g=8.0,
        note="502535 Li-polymer cell, about 400 mAh")
    bl, bw, bt = Q.usb_board
    zb = Q.usb_slot_z1 - bt
    add("usb_board", box(23.0, 23.0 + bl, -bw / 2, bw / 2, zb, Q.usb_slot_z1), "fr4", "base", -9,
        note="USB-C charge board")
    uw, ud, uh = Q.usb
    add("usb_c", box(Q.usb_slot_x1 - 0.1 - ud, Q.usb_slot_x1 - 0.1, -uw / 2, uw / 2, zb - uh, zb)
        .edges("|X").fillet(1.25),
        "steel", "base", -9, mass_g=0.5, note="USB-C receptacle, rear")
    pl = None
    for deg in PLUNGER_DEG:
        x, y = polar(Q.dimple_r, deg)
        b = cyl(Q.plunger_d / 2, Q.plunger_top - Q.plunger_len, Q.plunger_top, x, y)
        zc = Q.ring_z0 + Q.dimple_depth - 0.02 - Q.ball_d / 2     # ball seated in a detent
        b = b.union(cq.Workplane("XY").sphere(Q.ball_d / 2).translate((x, y, zc)))
        pl = b if pl is None else pl.union(b)
    add("plungers", pl, "steel", "base", 5, note="2 spring ball plungers, M4")

    add("bearing", tube(Q.brg_od / 2, Q.brg_id / 2, Q.boss_z1, Q.col_z1), "bearing", "rotor", 12,
        mass_g=Q.brg_mass_g, note="6810-2RS thin-section bearing, 50 x 65 x 7")
    add("ring", _ring(), "al6061", "rotor", 24, note="rotating ring, knurled, anodised")
    add("magnet", tube(Q.mag_od / 2, Q.mag_id / 2, Q.mag_z0, Q.mag_z0 + Q.mag_h), "ndfeb", "rotor", 18,
        note="24-pole encoder magnet ring, bonded into the ring")

    add("cup", _cup(), "pc_gf", "head", 34, note="head carrier; clamps the bearing inner race")
    add("board", cyl(Q.pcb_d / 2, Q.pcb_z0, Q.pcb_z1), "fr4", "head", 42, note="main board")
    blx, bly, blz = Q.ble
    add("ble_module", box(6 - blx / 2, 6 + blx / 2, -bly / 2, bly / 2, Q.pcb_z0 - blz, Q.pcb_z0),
        "part", "head", 42, mass_g=1.0, note="Bluetooth LE module, underside")
    sw = None
    for deg in SWITCH_DEG:
        b = rot_box(Q.sw[0], Q.sw[1], Q.pcb_z1, Q.sw_z1, Q.sw_r, deg)
        sw = b if sw is None else sw.union(b)
    add("switches", sw, "part", "head", 42, mass_g=0.6, note="3 tact switches, wired in parallel")
    leds = None
    for i in range(Q.led_n):
        b = rot_box(Q.led[0], Q.led[1], Q.pcb_z1, Q.pcb_z1 + Q.led[2], Q.led_r, i * 360 / Q.led_n)
        leds = b if leds is None else leds.union(b)
    add("leds", leds, "part", "head", 42, mass_g=0.2, note="12 RGB LEDs under the light pipe")
    hl = None
    for deg in Q.hall_deg:
        b = rot_box(Q.hall[1], Q.hall[0], Q.pcb_z1, Q.pcb_z1 + Q.hall[2], Q.hall_r, deg)
        hl = b if hl is None else hl.union(b)
    add("hall_sensors", hl, "part", "head", 42, mass_g=0.05, note="2 Hall latches in quadrature")
    pipe = tube(Q.pipe_od / 2, Q.pipe_id / 2, Q.pipe_z0, Q.pipe_z1)
    pipe = pipe.union(tube(Q.pipe_id / 2, Q.pipe_flange_id / 2, Q.pipe_flange_z0, Q.pipe_flange_z1))
    add("light_pipe", pipe, "pmma", "head", 52, note="clear light-pipe ring, frosted top")
    add("cap", _cap(), "pc_abs", "cap", 62, note="pressable cap carrier with 3 posts and 3 retaining hooks")
    add("display", cyl(Q.disp_d / 2, Q.disp_z0, Q.disp_z0 + Q.disp_t), "lcd", "cap", 70, mass_g=2.5,
        note="1.39 in round reflective memory LCD, 280 x 280")
    lens = cyl(Q.lens_d / 2, Q.lens_z0, Q.lens_z0 + Q.lens_t).faces(">Z").edges().chamfer(0.3)
    add("lens", lens, "pmma", "cap", 78, note="hard-coated lens, black mask and frosted light annulus")
    return P
