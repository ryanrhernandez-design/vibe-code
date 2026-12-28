"""Single source of truth for every mechanical dimension (mm).

Sign axes:     x = width, y = height (up), z = depth. z = 0 is the rear face
               (against the wall bracket), z = SIGN.depth is the front face.
               Origin in x/y is the centre of the display's active area.
Selector axes: z = 0 is the desk surface, the rotation axis is z.
"""
from types import SimpleNamespace as NS

# ---------------------------------------------------------------- materials
# density in g/cm^3; colour is only used for exports and section hatching
MATERIALS = {
    "pc_abs":   dict(rho=1.15, name="PC/ABS, black"),
    "pc_gf":    dict(rho=1.35, name="PC, 20% glass filled, black"),
    "pmma":     dict(rho=1.19, name="PMMA, clear"),
    "opal":     dict(rho=1.19, name="PMMA, opal diffuser"),
    "al6061":   dict(rho=2.70, name="Aluminium 6061"),
    "al5052":   dict(rho=2.68, name="Aluminium 5052"),
    "steel":    dict(rho=7.85, name="Steel"),
    "bearing":  dict(rho=5.26, name="Bearing, as catalogue mass"),
    "ndfeb":    dict(rho=5.00, name="Bonded NdFeB"),
    "fr4":      dict(rho=1.85, name="FR-4"),
    "glass":    dict(rho=1.86, name="E-paper panel, as datasheet mass"),
    "lipo":     dict(rho=2.30, name="Li-polymer pouch cell"),
    "foam":     dict(rho=0.25, name="PU foam"),
    "silicone": dict(rho=1.15, name="Silicone"),
    "part":     dict(rho=3.00, name="Electronic component"),
    "lcd":      dict(rho=2.50, name="Memory LCD glass"),
}

# ===================================================================== SIGN
SIGN = NS(
    # envelope
    w=209.0, h=144.0, depth=21.5, r=13.0,
    front_fillet=1.0, rear_chamfer=0.5,
    wall=2.0,                      # side wall at the rear bay

    # e-paper panel, Good Display GDEY075T7 (datasheet drawing)
    glass_w=170.20, glass_h=111.20, glass_t=1.25,
    active_w=163.20, active_h=97.92,
    border_top=3.49, border_bottom=9.79, border_side=3.50,
    fpc_w=12.5, fpc_len=24.0, fpc_x=-5.2,   # handedness of the offset: confirm on a sample
    panel_mass_g=44.0,

    # face, outside in
    rim=3.5,                       # housing rim outside the light
    diffuser_w=6.5, diffuser_t=2.5,
    inner_wall=1.5,                # between light and window
    window_t=2.0, window_gap=0.2,  # per side in the pocket
    window_adhesive=0.15,
    aperture_margin=0.5,           # clear aperture beyond the active area, per side

    # light engine
    cavity_w=5.0, cavity_d=6.5,
    led_pcb_t=0.8, led_pcb_w=9.0,
    led_pitch=5.0, led_size=(2.0, 2.0, 0.7),

    # depth stack behind the window (front to rear)
    web_t=0.8, web_open_margin=1.0,   # opening beyond the active area, per side
    gasket_t=0.3,
    foam_t=0.5,
    chassis_t=1.5, chassis_w=185.0, chassis_h=120.0,
    bay_d=13.0,
    cover_t=2.0, cover_gap=0.2,

    # chassis clamp bosses (frame columns, washer-head screws)
    cboss_d=4.6, cboss_xy=(89.3, 38.0), cboss_pilot=1.8,
    cwasher_d=6.0, cwasher_t=0.5, chead_d=3.8, chead_h=1.3,

    # battery, 2 cells in parallel
    cell=(60.0, 110.0, 12.0), cell_x=54.0, cell_tape=0.2, cell_mass_g=185.0,

    # main board
    pcb=(44.0, 139.0, 1.6), pcb_z=4.2,
    usb=(8.94, 7.35, 3.26), usb_overhang=1.4, usb_open=(9.4, 3.6),
    ble=(10.0, 15.0, 2.2),
    standoff_d=4.0, standoff_xy=(18.0, 50.0),

    # rear cover fixing: M2.5 into heat-set inserts
    boss_d=6.0, boss_top=11.5, insert_d=3.2, insert_depth=5.0,
    boss_xy=[(60.0, 67.5), (-60.0, 67.5), (60.0, -67.5), (-60.0, -67.5),
             (99.5, 0.0), (-99.5, 0.0)],
    screw_clear=2.8, screw_csk=5.0,

    # wall bracket and keyholes
    plate=(203.0, 100.0, 2.0), pad_t=0.5,
    plate_cutout=(62.0, 24.0, 6.0),   # half sizes and corner radius of the lightening window
    stud_xy=(96.5, 35.0), stud_neck_d=3.5, stud_head_d=6.5, stud_head_h=1.5,
    stud_neck_len=2.3,              # above the pad plane
    key_entry_d=7.2, key_slot_w=3.8, key_travel=7.0,
    plate_screw_xy=(78.0, 36.0), plate_screw_d=4.5,
)


def derive_sign(s):
    """Fill in the values that follow from the ones above. Call again after changing any of them."""
    # depth stack (z from the rear face)
    s.z_cover_top = s.cover_t                                  # 2.0
    s.z_chassis_rear = s.z_cover_top + s.bay_d                 # 15.0
    s.z_chassis_front = s.z_chassis_rear + s.chassis_t         # 16.5
    s.z_panel_rear = s.z_chassis_front + s.foam_t              # 17.0
    s.z_panel_front = s.z_panel_rear + s.glass_t               # 18.25
    s.z_web_rear = s.z_panel_front + s.gasket_t                # 18.55
    s.z_web_front = s.z_web_rear + s.web_t                     # 19.35
    s.z_window_rear = s.z_web_front + s.window_adhesive        # 19.5
    assert abs(s.z_window_rear + s.window_t - s.depth) < 1e-6
    s.z_diffuser_rear = s.depth - s.diffuser_t                 # 19.0
    s.z_cavity_rear = s.z_diffuser_rear - s.cavity_d           # 12.5
    s.z_led_pcb_rear = s.z_cavity_rear - s.led_pcb_t           # 11.7

    # face plan (half sizes)
    s.hw, s.hh = s.w / 2, s.h / 2
    s.diff_out = (s.hw - s.rim, s.hh - s.rim, s.r - s.rim)                       # 101, 68.5, R9.5
    s.diff_in = (s.diff_out[0] - s.diffuser_w, s.diff_out[1] - s.diffuser_w,
                 s.diff_out[2] - s.diffuser_w)                                   # 94.5, 62, R3
    s.pocket = (s.diff_in[0] - s.inner_wall, s.diff_in[1] - s.inner_wall,
                s.diff_in[2] - s.inner_wall)                                     # 93, 60.5, R1.5
    ledge = (s.diffuser_w - s.cavity_w) / 2                                      # 0.75
    s.cav_out = (s.diff_out[0] - ledge, s.diff_out[1] - ledge, s.diff_out[2] - ledge)
    s.cav_in = (s.diff_in[0] + ledge, s.diff_in[1] + ledge, s.diff_in[2] + ledge)
    s.bay = (s.hw - s.wall, s.hh - s.wall, s.r - s.wall)                         # 102.5, 70, R11
    s.led_c = ((s.cav_out[0] + s.cav_in[0]) / 2, (s.cav_out[1] + s.cav_in[1]) / 2,
               (s.cav_out[2] + s.cav_in[2]) / 2)                                 # LED centreline
    s.glass_cy = (s.border_top - s.border_bottom) / 2                            # -3.15
    s.glass_top = s.active_h / 2 + s.border_top
    s.glass_bottom = -s.active_h / 2 - s.border_bottom


derive_sign(SIGN)

# ================================================================= SELECTOR
SEL = NS(
    d=80.0, h=34.0,
    detents=24,

    # foot and stator
    foot_d=70.0, foot_t=2.0, foot_recess=1.0,
    base_d=76.0, base_z0=1.0, base_z1=10.5,
    boss_d=54.0, boss_z1=11.6,              # bearing inner-race seat
    col_d=50.0, col_bore=40.0,
    batt_pocket_d=44.0, batt_pocket_z1=8.2,
    cell=(25.0, 35.0, 5.0),                 # 502535, about 400 mAh
    usb_slot_w=10.0, usb_slot_z1=7.8, usb_slot_x0=21.0, usb_slot_x1=36.9,
    usb=(8.94, 7.35, 3.26), usb_open=(9.4, 3.6), usb_board=(13.0, 9.5, 0.8),

    # bearing 6810-2RS
    brg_id=50.0, brg_od=65.0, brg_w=7.0, brg_mass_g=52.0,

    # ring
    ring_z0=11.0, ring_z1=33.6,
    ring_bore_mag=60.2, ring_bore_top=53.6, ring_step_z=25.0,
    ring_top_fillet=1.0, ring_bottom_chamfer=0.5,
    dimple_r=34.5, dimple_base_r=1.7, dimple_depth=0.3,

    # encoder magnet ring
    mag_od=60.0, mag_id=54.0, mag_h=3.0, mag_z0=22.0, mag_poles=24,

    # detent plungers (2x, 180 deg apart)
    plunger_d=4.0, plunger_len=7.0, plunger_top=10.7, ball_d=2.5, ball_proud=0.6,

    # head: carrier cup, board, light pipe, cap
    cup_od=53.0, cup_id=51.0, cup_floor_t=1.5, cup_hole_d=30.0, cup_top=32.0,
    cup_screw_r=22.5,
    pcb_d=50.4, pcb_t=0.8, pcb_z0=22.6, pcb_post_r=19.0, pcb_post_d=4.0,
    ble=(10.0, 15.0, 2.0),
    sw=(4.5, 4.5, 2.5), sw_r=14.0,
    led_n=12, led_r=24.35, led=(1.6, 1.6, 0.6),
    hall=(1.4, 1.1, 0.4), hall_r=24.3, hall_deg=(15.0, 52.5),
    pipe_od=50.8, pipe_id=46.6, pipe_z0=24.2, pipe_z1=32.1,
    pipe_flange_id=43.6, pipe_flange_z0=24.6, pipe_flange_z1=25.6,
    cap_d=46.2, cap_z0=27.4, cap_z1=31.5, cap_post_d=3.5, cap_travel=0.25,
    hook_r_in=20.5, hook_r_out=21.6, hook_w=4.0, hook_tip_r=22.6, hook_tip_t=0.5,
    disp_d=38.08, disp_t=0.9, disp_active_d=35.28,
    lens_d=52.8, lens_t=1.5, lens_z0=32.5,
)


def derive_sel(q):
    """Fill in the values that follow from the ones above. Call again after changing any of them."""
    q.col_z1 = q.boss_z1 + q.brg_w              # 18.6
    q.cup_floor_z1 = q.col_z1 + q.cup_floor_t   # 20.1
    q.pcb_z1 = q.pcb_z0 + q.pcb_t               # 23.4
    q.sw_z1 = q.pcb_z1 + q.sw[2]                # 25.9
    q.disp_z0 = q.cap_z1                        # 31.5
    assert abs(q.lens_z0 + q.lens_t - q.h) < 1e-6


derive_sel(SEL)
