"""Sizing check for the selector's encoder magnets (prototype variant).

The 24 disc magnets carry no load. They are the targets of two Hall latches, so the figure that
matters is the flux density at each sensor's Hall element, against the latch's switching threshold.

Model: each magnet is two uniformly charged discs (+/- Br) at its end faces, summed numerically.
Geometry comes from proto.py. Sensor figures are from the TI DRV5011 data sheet (SLVSCY6B):
B_OP 0.6 / 2 / 3.8 mT, B_RP -3.8 / -2 / -0.6 mT, and the Hall element 1.03 mm above the back of a
1.52 mm thick TO-92 body, so about 0.49 mm below the marked face.

Run: python3 magnet_field.py
"""
import numpy as np

import proto
from proto import BUY, SP
from params import SEL as Q

BR_N48 = 1.38                      # T, typical remanence for N48 (the grade spans about 1.37 to 1.42)
B_OP = (0.6, 2.0, 3.8)             # mT: min, typ, max
ELEMENT_DEPTH = 1.52 - 1.03        # mm below the marked face
N = Q.detents
R_FACE, MAG_Z = SP.mag_bore / 2, SP.mag_z


def _disc(radius, n=18):
    pts, w = [], []
    for i in range(n):
        r0, r1 = radius * i / n, radius * (i + 1) / n
        rc = (r0 + r1) / 2
        m = max(6, int(round(2 * np.pi * rc / (radius / n))))
        for k in range(m):
            a = 2 * np.pi * (k + 0.5) / m
            pts.append((rc * np.cos(a), rc * np.sin(a)))
            w.append(np.pi * (r1 ** 2 - r0 ** 2) / m)
    return np.array(pts), np.array(w)


def sources(d, length, br, rot_deg, only=None):
    """Charge points (mm) and weights for the ring turned by rot_deg. Poles alternate round the ring."""
    pts, w = _disc(d / 2)
    P, Qw = [], []
    for i in range(N):
        if only is not None and i not in only:
            continue
        th = np.radians(i * 360.0 / N + SP.mag_phase + rot_deg)
        er, et = np.array([np.cos(th), np.sin(th), 0.0]), np.array([-np.sin(th), np.cos(th), 0.0])
        ez = np.array([0.0, 0.0, 1.0])
        sign = 1 if i % 2 == 0 else -1
        for rr, s in ((R_FACE, -1), (R_FACE + length, +1)):
            c = er * rr + ez * MAG_Z
            P.append(c + np.outer(pts[:, 0], et) + np.outer(pts[:, 1], ez))
            Qw.append(sign * s * br * w)
    return np.vstack(P), np.concatenate(Qw)


def field(point, P, Qw):
    """Flux density vector in mT at a point (mm)."""
    r = np.asarray(point) - P
    return 1e3 * (Qw[:, None] * r / (np.linalg.norm(r, axis=1) ** 3)[:, None]).sum(axis=0) / (4 * np.pi)


def radial_at_sensor(deg, rot, d, length, br, extra_gap=0.0, dz=0.0, depth=ELEMENT_DEPTH):
    th = np.radians(deg)
    r = SP.hall_r1 - depth - extra_gap
    P, Qw = sources(d, length, br, rot)
    b = field((r * np.cos(th), r * np.sin(th), MAG_Z + dz), P, Qw)
    return b[0] * np.cos(th) + b[1] * np.sin(th)


def sweep(d, length, br, **kw):
    rots = np.arange(0.0, 30.0, 0.125)
    return rots, np.array([radial_at_sensor(SP.hall_deg[0], r, d, length, br, **kw) for r in rots])


def row(label, d, length, br, **kw):
    rots, b = sweep(d, length, br, **kw)
    peak = np.abs(b).max()
    cross = [rots[i] for i in range(len(b) - 1) if b[i] * b[i + 1] < 0]           # pole boundaries
    late = max(min(abs(r - c) for c in cross) for r, v in zip(rots, b) if abs(v) < B_OP[2])
    print(f"| {label} | {peak:.0f} | {peak / B_OP[2]:.0f}x | {late:.2f} |")
    return peak


def main():
    d, length = BUY.magnet
    gap = R_FACE - SP.hall_r1
    print(f"Magnets: {N} x {d:g} x {length:g} mm, inner faces at r {R_FACE:g}, alternating poles")
    print(f"Sensor: marked face at r {SP.hall_r1:g}; gap magnet face to marked face {gap:.2f} mm, "
          f"to the Hall element {gap + ELEMENT_DEPTH:.2f} mm\n")
    print("| Case | Peak field at the element, mT | Margin over 3.8 mT | Edge lands within, degrees of the pole boundary |")
    print("|---|---|---|---|")
    row(f"{d:g} x {length:g} N48, nominal", d, length, BR_N48)
    row("Same, element 0.12 mm deeper, magnets 5% weak", d, length, BR_N48 * 0.95, depth=ELEMENT_DEPTH + 0.115)
    row("Worst stack: gap +1.0 mm, sensor 1.5 mm off the magnet axis, magnets 10% weak", d, length, BR_N48 * 0.9,
        extra_gap=1.0, dz=1.5, depth=ELEMENT_DEPTH + 0.115)
    for dd, ll in ((2.0, 1.0), (2.0, 2.0), (3.0, 1.0), (4.0, 2.0)):
        row(f"For comparison: {dd:g} x {ll:g} N48, nominal", dd, ll, BR_N48)

    print("\nField at each sensor with the ring resting in a detent (mT):")
    for k in range(4):
        vals = [radial_at_sensor(h, k * 360.0 / N, d, length, BR_N48) for h in SP.hall_deg]
        print(f"  detent {k}: sensor A {vals[0]:+6.1f}, sensor B {vals[1]:+6.1f}")

    print("\nStray field (largest over one pole pitch, mT):")
    for name, pt in ((f"outside of the ring, r {Q.d / 2:g}", (Q.d / 2, 0.0, MAG_Z)),
                     (f"10 mm beyond the ring, r {Q.d / 2 + 10:g}", (Q.d / 2 + 10, 0.0, MAG_Z)),
                     ("top of the bearing's outer race, r 30, z 18.6", (30.0, 0.0, 18.6)),
                     ("plunger ball, r 34.5, z 11.3", (34.5, 0.0, 11.3))):
        best = max(np.linalg.norm(field(pt, *sources(d, length, BR_N48, r))) for r in np.arange(0, 30.01, 0.5))
        print(f"  {name}: {best:.2f}")

    print("\nBench check, one loose magnet on the sensor's axis: distance from the magnet's face to the")
    print("sensor's marked face at which the field falls to each threshold:")
    rm = d / 2
    for name, thr in zip(("least sensitive part, 3.8 mT", "typical part, 2 mT", "most sensitive part, 0.6 mT"), B_OP[::-1]):
        z = np.arange(1.0, 40.0, 0.01)
        b = 1e3 * BR_N48 / 2 * ((z + length) / np.hypot(z + length, rm) - z / np.hypot(z, rm))
        print(f"  {name}: {z[b >= thr].max() - ELEMENT_DEPTH:.1f} mm")

    mu0 = 4e-7 * np.pi
    m = BR_N48 * np.pi * (rm * 1e-3) ** 2 * length * 1e-3 / mu0
    dcc = 2 * (R_FACE + length / 2) * np.sin(np.pi / N) * 1e-3
    print(f"\nNeighbouring magnets are {dcc * 1e3:.1f} mm apart and pull sideways on each other with about "
          f"{3 * mu0 * m * m / (4 * np.pi * dcc ** 4) * 1e3:.0f} mN (point-dipole estimate); one magnet weighs about 1.1 mN.")


if __name__ == "__main__":
    main()
