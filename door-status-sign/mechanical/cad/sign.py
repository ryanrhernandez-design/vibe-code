"""Door sign: parametric CadQuery model. build() returns {name: part dict}."""
import cadquery as cq

from cadlib import box, cyl, rbox, rounded_rect_path, rring
from params import SIGN as S


def _frame():
    f = rbox(S.hw, S.hh, S.r, 0, S.depth)
    f = f.faces(">Z").edges().fillet(S.front_fillet)
    f = f.faces("<Z").edges().chamfer(S.rear_chamfer)
    # rear bay, open to the back, full interior up to the LED board land
    f = f.cut(rbox(*S.bay, 0, S.z_cavity_rear))
    # display bay inside the inner wall, up to the web
    f = f.cut(rbox(*S.pocket, S.z_cavity_rear, S.z_web_rear))
    # light cavity and diffuser seat
    f = f.cut(rring(S.cav_out, S.cav_in, S.z_cavity_rear, S.z_diffuser_rear))
    f = f.cut(rring(S.diff_out, S.diff_in, S.z_diffuser_rear, S.depth))
    # window pocket and viewing opening through the web
    f = f.cut(rbox(*S.pocket, S.z_web_front, S.depth))
    f = f.cut(rbox(S.active_w / 2 + S.web_open_margin, S.active_h / 2 + S.web_open_margin, 1.0,
                   S.z_web_rear, S.z_web_front))
    # rear-cover bosses, tied into the side wall, below the LED board
    for x, y in S.boss_xy:
        b = cyl(S.boss_d / 2, S.z_cover_top, S.boss_top, x, y)
        if abs(y) > 1:   # top and bottom walls
            sgn = 1 if y > 0 else -1
            y0, y1 = sorted((y, sgn * (S.bay[1] + 0.1)))
            b = b.union(box(x - S.boss_d / 2, x + S.boss_d / 2, y0, y1, S.z_cover_top, S.boss_top))
        else:            # side walls
            sgn = 1 if x > 0 else -1
            x0, x1 = sorted((x, sgn * (S.bay[0] + 0.1)))
            b = b.union(box(x0, x1, -S.boss_d / 2, S.boss_d / 2, S.z_cover_top, S.boss_top))
        f = f.union(b)
        f = f.cut(cyl(S.insert_d / 2, S.z_cover_top, S.z_cover_top + S.insert_depth, x, y))
    # chassis clamp columns hanging from the web, ribbed to the inner wall
    cx, cy = S.cboss_xy
    top = S.z_chassis_rear - 0.1
    for sx in (1, -1):
        for sy in (1, -1):
            x, y = sx * cx, sy * cy
            c = cyl(S.cboss_d / 2, top, S.z_web_rear + 0.05, x, y)
            x0, x1 = sorted((x, sx * (S.pocket[0] + 0.1)))
            c = c.union(box(x0, x1, y - 1.0, y + 1.0, S.z_chassis_front + 0.2, S.z_web_rear + 0.05))
            f = f.union(c)
            f = f.cut(cyl(S.cboss_pilot / 2, top, top + 3.5, x, y))
    # USB-C opening through the bottom wall
    uz = S.pcb_z + S.pcb[2] + S.usb[2] / 2
    f = f.cut(box(-S.usb_open[0] / 2, S.usb_open[0] / 2, -S.hh - 1, -S.bay[1] + 0.1,
                  uz - S.usb_open[1] / 2, uz + S.usb_open[1] / 2)
              .edges("|Y").fillet(1.2))
    return f


def _cover():
    g = S.cover_gap
    c = rbox(S.bay[0] - g, S.bay[1] - g, S.bay[2] - g, 0, S.cover_t)
    for x, y in S.boss_xy:
        c = c.cut(cyl(S.screw_clear / 2, 0, S.cover_t, x, y))
        c = c.cut(cq.Workplane("XY").center(x, y).circle(S.screw_csk / 2)
                  .workplane(offset=1.2).circle(S.screw_clear / 2).loft(combine=True))
    sx0, sy0 = S.stud_xy
    for sx in (1, -1):
        for sy in (1, -1):
            x, y = sx * sx0, sy * sy0            # stud position when hung
            c = c.cut(cyl(S.key_entry_d / 2, 0, S.cover_t, x, y - S.key_travel))
            c = c.cut(box(x - S.key_slot_w / 2, x + S.key_slot_w / 2, y - S.key_travel, y, 0, S.cover_t))
            c = c.cut(cyl(S.key_slot_w / 2, 0, S.cover_t, x, y))
    return c


def _chassis():
    c = rbox(S.chassis_w / 2, S.chassis_h / 2, 1.0, S.z_chassis_rear, S.z_chassis_front)
    cx, cy = S.cboss_xy
    for sx in (1, -1):
        for sy in (1, -1):
            x, y = sx * cx, sy * cy
            c = c.cut(cyl(S.cboss_d / 2 + 0.2, S.z_chassis_rear, S.z_chassis_front, x, y))
            x0, x1 = sorted((x, sx * (S.chassis_w / 2 + 1)))
            c = c.cut(box(x0, x1, y - S.cboss_d / 2 - 0.2, y + S.cboss_d / 2 + 0.2,
                          S.z_chassis_rear, S.z_chassis_front))
    # notch for the display tail to wrap round the bottom edge
    c = c.cut(box(S.fpc_x - S.fpc_w / 2 - 1.5, S.fpc_x + S.fpc_w / 2 + 1.5,
                  -S.chassis_h / 2 - 1, -S.chassis_h / 2 + 3.0, S.z_chassis_rear, S.z_chassis_front))
    return c


def _wall_plate():
    pw, ph, pt = S.plate
    z1 = -S.pad_t
    p = rbox(pw / 2, ph / 2, 4.0, z1 - pt, z1)
    p = p.cut(rbox(*S.plate_cutout, z1 - pt, z1))
    px, py = S.plate_screw_xy
    for sx in (1, -1):
        for sy in (1, -1):
            p = p.cut(cyl(S.plate_screw_d / 2, z1 - pt, z1, sx * px, sy * py))
    return p


def _studs():
    z1 = -S.pad_t
    sx0, sy0 = S.stud_xy
    out = None
    for sx in (1, -1):
        for sy in (1, -1):
            x, y = sx * sx0, sy * sy0
            st = cyl(S.stud_neck_d / 2, z1 - S.plate[2], S.stud_neck_len, x, y)
            st = st.union(cyl(S.stud_head_d / 2, S.stud_neck_len, S.stud_neck_len + S.stud_head_h, x, y))
            out = st if out is None else out.union(st)
    return out


def _leds():
    pts, total, step = rounded_rect_path(*S.led_c, S.led_pitch)
    lx, ly, lz = S.led_size
    out = None
    for x, y, ang in pts:
        b = (cq.Workplane("XY").workplane(offset=S.z_cavity_rear).rect(lx, ly).extrude(lz)
             .rotate((0, 0, 0), (0, 0, 1), ang).translate((x, y, 0)))
        out = b if out is None else out.add(b)
    return out.combine(), len(pts), total, step


def build():
    P = {}

    def add(name, shape, mat, group, explode, mass_g=None, note=""):
        P[name] = dict(shape=shape, mat=mat, group=group, explode=explode, mass_g=mass_g, note=note)

    add("frame", _frame(), "pc_abs", "housing", 0, note="one-piece housing, matte black")
    add("rear_cover", _cover(), "pc_abs", "housing", -34, note="inset rear cover with keyholes")

    g = S.window_gap
    add("window", rbox(S.pocket[0] - g, S.pocket[1] - g, S.pocket[2] - g, S.z_window_rear, S.depth),
        "pmma", "optics", 46, note="anti-glare, UV-filtering, black-masked on the rear face")
    c = 0.1
    add("diffuser",
        rring((S.diff_out[0] - c, S.diff_out[1] - c, S.diff_out[2] - c),
              (S.diff_in[0] + c, S.diff_in[1] + c, S.diff_in[2] + c), S.z_diffuser_rear, S.depth),
        "opal", "optics", 30, note="opal light frame, flush with the front")

    led_out = (S.bay[0] - 0.2, S.bay[1] - 0.2, S.bay[2] - 0.2)
    led_in = (led_out[0] - S.led_pcb_w, led_out[1] - S.led_pcb_w, led_out[2] - S.led_pcb_w)
    add("led_board", rring(led_out, led_in, S.z_led_pcb_rear, S.z_cavity_rear), "fr4", "light", -8,
        note="frame-shaped RGB LED board")
    leds, n, total, step = _leds()
    add("leds", leds, "part", "light", -8, note=f"{n} RGB LEDs at {step:.2f} mm pitch on a {total:.0f} mm path")
    S.led_count, S.led_path, S.led_step = n, total, step

    gw = (S.glass_w / 2, S.glass_h / 2)
    add("gasket",
        box(-gw[0], gw[0], S.glass_bottom, S.glass_top, S.z_panel_front, S.z_web_rear)
        .cut(rbox(S.active_w / 2 + S.web_open_margin, S.active_h / 2 + S.web_open_margin, 1.0,
                  S.z_panel_front, S.z_web_rear)),
        "foam", "display", 14, note="black foam gasket")
    add("panel", box(-gw[0], gw[0], S.glass_bottom, S.glass_top, S.z_panel_rear, S.z_panel_front),
        "glass", "display", 6, mass_g=S.panel_mass_g, note="GDEY075T7 7.5 in e-paper, 800 x 480")
    # display tail: wraps round the chassis edge and drops to the main board
    tail = box(S.fpc_x - S.fpc_w / 2, S.fpc_x + S.fpc_w / 2, S.glass_bottom - 1.2, S.glass_bottom,
               S.z_chassis_rear - 0.25, S.z_panel_rear + 0.1)
    add("panel_tail", tail, "part", "display", 6, mass_g=0.3, note="24-way display flex, 24 mm long")
    add("foam", box(-84.0, 84.0, S.glass_bottom + 2.6, S.glass_top - 1.0, S.z_chassis_front, S.z_panel_rear),
        "foam", "display", -2, note="backing foam")
    add("chassis", _chassis(), "al5052", "structure", -10, note="stiffener and battery carrier")

    # clamp screws with washers on the chassis columns
    cx, cy = S.cboss_xy
    scr = None
    zt = S.z_chassis_rear - 0.1
    for sx in (1, -1):
        for sy in (1, -1):
            w = cyl(S.cwasher_d / 2, zt - S.cwasher_t, zt, sx * cx, sy * cy)
            w = w.union(cyl(S.chead_d / 2, zt - S.cwasher_t - S.chead_h, zt - S.cwasher_t, sx * cx, sy * cy))
            scr = w if scr is None else scr.union(w)
    add("chassis_screws", scr, "steel", "structure", -16, note="4 thread-forming screws with washers")

    cw, ch, ct = S.cell
    z1 = S.z_chassis_rear - S.cell_tape
    for i, sx in enumerate((-1, 1)):
        add(f"cell_{i + 1}", rbox(cw / 2, ch / 2, 2.0, z1 - ct, z1, cx=sx * S.cell_x),
            "lipo", "power", -20, mass_g=S.cell_mass_g, note="10 Ah Li-polymer pouch cell")

    pw, ph, pt = S.pcb
    y0 = -S.bay[1] + 0.5
    add("main_board", box(-pw / 2, pw / 2, y0, y0 + ph, S.pcb_z, S.pcb_z + pt), "fr4", "electronics", -26,
        note="main board, centre spine")
    zt = S.pcb_z + pt
    uw, ud, uh = S.usb
    add("usb_c", box(-uw / 2, uw / 2, y0 - S.usb_overhang, y0 - S.usb_overhang + ud, zt, zt + uh)
        .edges("|Y").fillet(1.25),
        "steel", "electronics", -26, mass_g=0.5, note="USB-C receptacle, bottom edge")
    bw, bh, bt = S.ble
    add("ble_module", box(-bw / 2, bw / 2, y0 + ph - bh, y0 + ph, zt, zt + bt), "part", "electronics", -26,
        mass_g=1.0, note="Bluetooth LE module, antenna at the top edge")
    sx0, sy0 = S.standoff_xy
    so = None
    for sx in (1, -1):
        for sy in (1, -1):
            c1 = cyl(S.standoff_d / 2, zt, S.z_chassis_rear, sx * sx0, sy * sy0)
            so = c1 if so is None else so.union(c1)
    add("standoffs", so, "al6061", "electronics", -18, note="4 board standoffs pressed into the chassis")

    plate = _wall_plate().cut(_studs())
    add("wall_plate", plate, "al5052", "mount", -62, note="wall bracket, 2 mm, lightening window")
    add("studs", _studs(), "steel", "mount", -62, note="4 self-clinching shoulder studs")
    return P
