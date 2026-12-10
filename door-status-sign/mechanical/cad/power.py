"""Battery-life and detent estimates quoted in SPEC.md. Run: python3 power.py"""
import math

from params import SEL as Q
from params import SIGN as S

# ---- sign light frame -------------------------------------------------
PATH_MM = 641.3                      # LED centreline, from the CAD model
AREA_M2 = PATH_MM * S.diffuser_w * 1e-6
LED_LM_PER_W = 50.0                  # average over the status colours (red ~50, green ~90, blue ~20)
OPTICAL_EFF = 0.55                   # cavity plus opal diffuser
DRIVER_EFF = 0.85
V_CELL = 3.7
CAPACITY_MAH = 2 * 10000
USABLE = 0.85                        # ageing, cut-off voltage, cold
SELF_DISCHARGE_PER_MONTH = 0.02
ELECTRONICS_MAH_DAY = 0.7            # radio link, sleep, 30 display refreshes


def light_power_w(cd_m2):
    lumens = math.pi * cd_m2 * AREA_M2          # Lambertian emitter
    return lumens / (LED_LM_PER_W * OPTICAL_EFF * DRIVER_EFF)


def days(cd_m2, lit_hours_per_day):
    ma = light_power_w(cd_m2) / V_CELL * 1000
    base = ELECTRONICS_MAH_DAY + CAPACITY_MAH * SELF_DISCHARGE_PER_MONTH / 30
    return CAPACITY_MAH * USABLE / (ma * lit_hours_per_day + base)


print(f"light frame area {AREA_M2 * 1e4:.1f} cm2")
print("luminance  power   current | 4 h every day | 9 h on weekdays | always on")
for L in (250, 500, 1000):
    p = light_power_w(L)
    print(f"{L:5d} cd/m2 {p:5.2f} W {p / V_CELL * 1000:5.0f} mA |"
          f" {days(L, 4):6.0f} days   | {days(L, 9 * 5 / 7):6.0f} days     | {days(L, 24):5.1f} days")
print(f"light off: {days(0, 0):.0f} days (self-discharge limited)")

# ---- selector detent --------------------------------------------------
n, force, r = 2, 2.5, Q.dimple_r / 1000          # plungers, N each at working stroke, m
alpha = math.atan(Q.dimple_depth / Q.dimple_base_r)
mu = 0.10
t0 = n * force * r * math.tan(alpha)
t1 = n * force * r * (math.tan(alpha) + mu) / (1 - mu * math.tan(alpha))
print(f"\ndetent flank {math.degrees(alpha):.1f} deg, torque {t0 * 1000:.0f} to {t1 * 1000:.0f} mN.m,"
      f" finger force at the rim {t0 / 0.040:.2f} to {t1 / 0.040:.2f} N")
mass_kg, mu_foot, r_foot = 0.361, 0.8, Q.foot_d / 2000
slip = 2 / 3 * mu_foot * mass_kg * 9.81 * r_foot
print(f"desk grip torque {slip * 1000:.0f} mN.m (mass {mass_kg * 1000:.0f} g, mu {mu_foot}), margin {slip / t1:.1f}x to {slip / t0:.1f}x")
print(f"detent pitch at the rim {math.pi * Q.d / Q.detents:.1f} mm, at the track {2 * math.pi * Q.dimple_r / Q.detents:.1f} mm")
