"""Screen artwork used by the CAD renders: the e-paper image and the selector's top face.

    python3 textures.py <out_dir> [bold_font_file]
"""
import math
import os
import sys

from PIL import Image, ImageDraw, ImageFont

OUT = sys.argv[1]
FONT = sys.argv[2] if len(sys.argv) > 2 else "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
os.makedirs(OUT, exist_ok=True)

# e-paper tones from the panel datasheet: white 35% reflectance, contrast 8:1
EP_WHITE, EP_BLACK = (160, 160, 160), (59, 59, 59)
LCD_BG, LCD_INK = (178, 184, 176), (31, 33, 36)
MASK = (9, 9, 11)

STATES = {   # name: (light colour, sign lines, sign small line, selector lines)
    "red":     ((255, 48, 38),  ["IN A", "MEETING"], None, ["IN A", "MEETING"]),
    "amber":   ((255, 158, 22), ["ON THE", "PHONE"], None, ["ON THE", "PHONE"]),
    "green":   ((40, 215, 95),  ["AVAILABLE"], "KNOCK AND COME IN", ["AVAILABLE"]),
    "blue":    ((45, 125, 255), ["FOCUS", "TIME"], None, ["FOCUS", "TIME"]),
    "magenta": ((235, 55, 200), ["BACK AT", "2:30"], None, ["BACK AT", "2:30"]),
}
ORDER = ["green", "amber", "red", "blue", "magenta"]


def font(size):
    return ImageFont.truetype(FONT, size)


def cap_h(f):
    b = f.getbbox("H")
    return b[3] - b[1]


def fit(lines, box_w, box_h, gap=0.30):
    lo, hi = 8, 600
    while hi - lo > 1:
        mid = (lo + hi) // 2
        f = font(mid)
        ch = cap_h(f)
        w = max(f.getlength(s) for s in lines)
        h = len(lines) * ch + (len(lines) - 1) * ch * gap
        lo, hi = (mid, hi) if (w <= box_w and h <= box_h) else (lo, mid)
    return font(lo)


def panel(lines, small):
    W, H = 800, 480
    im = Image.new("RGB", (W, H), EP_WHITE)
    d = ImageDraw.Draw(im)
    d.fontmode = "1"                       # the panel is 1-bit
    if small:
        f1, f2 = fit(lines, W - 120, 190), fit([small], W - 120, 46)
        c1, c2 = cap_h(f1), cap_h(f2)
        top = (H - (c1 + 50 + c2)) / 2
        d.text((W / 2, round(top + c1)), lines[0], font=f1, fill=EP_BLACK, anchor="ms")
        d.text((W / 2, round(top + c1 + 50 + c2)), small, font=f2, fill=EP_BLACK, anchor="ms")
    else:
        f = fit(lines, W - 112, H - 112)
        ch = cap_h(f)
        y = (H - (len(lines) * ch + (len(lines) - 1) * ch * 0.30)) / 2 + ch
        for s in lines:
            d.text((W / 2, round(y)), s, font=f, fill=EP_BLACK, anchor="ms")
            y += ch * 1.30
    return im


def lens(name, colour, lines, lit=True):
    """Top face of the selector, 52.8 mm across. Returns (colour map, emissive map)."""
    N, D = 1024, 52.8
    k = N / D
    c = N / 2
    ss = 2
    big = Image.new("RGB", (N * ss, N * ss), MASK)
    emit = Image.new("RGB", (N * ss, N * ss), (0, 0, 0))
    d, e = ImageDraw.Draw(big), ImageDraw.Draw(emit)

    def disc(draw, r_mm, fill):
        r = r_mm * k * ss
        draw.ellipse((c * ss - r, c * ss - r, c * ss + r, c * ss + r), fill=fill)

    off = (52, 54, 56)
    disc(d, 25.4, colour if lit else off)   # light annulus 23.3 to 25.4 mm radius
    disc(d, 23.3, MASK)
    if lit:
        disc(e, 25.4, colour)
        disc(e, 23.3, (0, 0, 0))
    disc(d, 17.64, LCD_BG)                  # display active area, 35.28 mm
    big = big.resize((N, N), Image.LANCZOS)
    emit = emit.resize((N, N), Image.LANCZOS)
    d = ImageDraw.Draw(big)
    f = fit(lines, 23.5 * k, 11.5 * k, gap=0.34)
    ch = cap_h(f)
    y = c - 1.2 * k - (len(lines) * ch + (len(lines) - 1) * ch * 0.34) / 2 + ch
    for s in lines:
        d.text((c, round(y)), s, font=f, fill=LCD_INK, anchor="ms")
        y += ch * 1.34
    fs = font(round(1.9 * k))
    d.text((c, c + 10.6 * k), "ON THE DOOR", font=fs, fill=LCD_INK, anchor="ms")
    idx = ORDER.index(name) if name in ORDER else 0
    for i in range(10):                     # position dots along the top arc
        a = math.radians(-90 + (i - 4.5) * 9.5)
        x, yy = c + 15.3 * k * math.cos(a), c + 15.3 * k * math.sin(a)
        r = (0.62 if i == idx else 0.36) * k
        d.ellipse((x - r, yy - r, x + r, yy + r), fill=LCD_INK if i == idx else (120, 125, 120))
    return big, emit


for name, (colour, lines, small, sel_lines) in STATES.items():
    panel(lines, small).save(f"{OUT}/panel_{name}.png")
    a, b = lens(name, colour, sel_lines)
    a.save(f"{OUT}/lens_{name}.png")
    b.save(f"{OUT}/lens_{name}_emit.png")
panel(["AVAILABLE"], "KNOCK AND COME IN").save(f"{OUT}/panel_off.png")
a, b = lens("green", (0, 0, 0), ["AVAILABLE"], lit=False)
a.save(f"{OUT}/lens_off.png")
b.save(f"{OUT}/lens_off_emit.png")
print("textures written to", OUT)
