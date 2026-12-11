"""Small CadQuery helpers shared by the sign and selector models."""
import math

import cadquery as cq


def rbox(hw, hh, r, z0, z1, cx=0.0, cy=0.0):
    """Rounded-rectangle prism from half sizes; r <= 0 gives sharp corners."""
    wp = cq.Workplane("XY").workplane(offset=z0).center(cx, cy).rect(2 * hw, 2 * hh).extrude(z1 - z0)
    if r > 0:
        wp = wp.edges("|Z").fillet(r)
    return wp


def rring(outer, inner, z0, z1):
    """Rounded-rectangle ring; outer and inner are (half_w, half_h, radius)."""
    return rbox(*outer, z0, z1).cut(rbox(*inner, z0, z1))


def box(x0, x1, y0, y1, z0, z1):
    return (cq.Workplane("XY").workplane(offset=z0)
            .center((x0 + x1) / 2, (y0 + y1) / 2).rect(x1 - x0, y1 - y0).extrude(z1 - z0))


def cyl(r, z0, z1, x=0.0, y=0.0):
    return cq.Workplane("XY").workplane(offset=z0).center(x, y).circle(r).extrude(z1 - z0)


def tube(r_out, r_in, z0, z1):
    return cq.Workplane("XY").workplane(offset=z0).circle(r_out).circle(r_in).extrude(z1 - z0)


def polar(r, deg):
    a = math.radians(deg)
    return r * math.cos(a), r * math.sin(a)


def rot_box(lx, ly, z0, z1, r, deg):
    """Box lx (radial) by ly (tangential), centred at radius r and angle deg."""
    b = cq.Workplane("XY").workplane(offset=z0).center(r, 0).rect(lx, ly).extrude(z1 - z0)
    return b.rotate((0, 0, 0), (0, 0, 1), deg)


def rounded_rect_path(hw, hh, r, pitch):
    """Points and tangent angles (deg) at equal spacing along a rounded rectangle."""
    sx, sy = 2 * (hw - r), 2 * (hh - r)
    quarter = math.pi * r / 2
    # start at the middle of the bottom edge, run counter-clockwise
    segs = [("line", (-(hw - r), -hh), (hw - r, -hh), 0.0, sx),
            ("arc", (hw - r, -(hh - r)), -90.0, None, quarter),
            ("line", (hw, -(hh - r)), (hw, hh - r), 90.0, sy),
            ("arc", (hw - r, hh - r), 0.0, None, quarter),
            ("line", (hw - r, hh), (-(hw - r), hh), 180.0, sx),
            ("arc", (-(hw - r), hh - r), 90.0, None, quarter),
            ("line", (-hw, hh - r), (-hw, -(hh - r)), 270.0, sy),
            ("arc", (-(hw - r), -(hh - r)), 180.0, None, quarter)]
    total = sum(s[4] for s in segs)
    n = round(total / pitch)
    step = total / n
    out = []
    for i in range(n):
        d = (i + 0.5) * step
        for kind, a, b, ang, length in segs:
            if d <= length:
                k = d / length
                if kind == "line":
                    out.append((a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, ang))
                else:
                    th = math.radians(b) + k * math.pi / 2
                    out.append((a[0] + r * math.cos(th), a[1] + r * math.sin(th), math.degrees(th) + 90))
                break
            d -= length
    return out, total, step


def volume(obj):
    return obj.val().Volume() if isinstance(obj, cq.Workplane) else obj.Volume()


def bbox(obj):
    bb = obj.val().BoundingBox() if isinstance(obj, cq.Workplane) else obj.BoundingBox()
    return (bb.xmin, bb.xmax, bb.ymin, bb.ymax, bb.zmin, bb.zmax)
