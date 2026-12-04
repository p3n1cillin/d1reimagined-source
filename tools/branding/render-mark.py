# SPDX-License-Identifier: GPL-2.0-or-later
"""Render the D1 Reimagined logo (branding/logo.svg) with Pillow: mark-512.png, logo-256.png and logo.ico.

Usage:  python tools/branding/render-mark.py [--out-dir branding]

The geometry is defined once, here, in a 100 x 100 design square, and mirrored by hand in branding/logo.svg and in
tools/launcher/src/ui_draw.cpp (drawMark). It is a RECREATION from a description of the Discord server's logo (the
original file is pending): a rounded dark-navy square, a bold blue geometric "D" and a glowing white orb in its counter.
Output is deterministic: the same bytes on every run. branding/mark-512.png keeps its name because the emulator's
Discord presence links to it by URL.
"""
import argparse
import math
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

# --- geometry (design units, 0..100) --------------------------------------------------------------------------
CORNER = 22.0                              # rounded-square radius
BG_TOP, BG_BOTTOM = (0x14, 0x1A, 0x33), (0x0D, 0x11, 0x24)
D_LEFT, D_TOP, D_BOTTOM, D_ARC_X = 16.0, 15.0, 85.0, 50.0   # the D's outer outline: bar + half circle
D_STROKE = 22.0                            # its thickness; the counter is the outline inset by this
BLUE_A, BLUE_B = (0x3A, 0x66, 0xFF), (0x6F, 0x8D, 0xFF)     # top-left -> bottom-right
ORB = (47.0, 50.0)                         # orb centre, slightly left of the counter's centre
ORB_CORE_R, ORB_HALO_R = 11.0, 20.0
HALO_STOPS = ((0.0, (255, 255, 255), 0.95), (0.55, (0xDF, 0xE8, 0xFF), 0.55), (1.0, (0xDF, 0xE8, 0xFF), 0.0))
CORE_A, CORE_B = (255, 255, 255), (0xE3, 0xEB, 0xFF)
SPEC = (43.6, 46.2, 3.0)                   # specular highlight (x, y, r), top-left of the orb


def d_polygon(inset, steps=96):
    """The D outline inset by `inset` (0 = outer): left bar and a half circle on the right."""
    top, bottom, left = D_TOP + inset, D_BOTTOM - inset, D_LEFT + inset
    cy, r = (top + bottom) / 2, (bottom - top) / 2
    pts = [(left, top), (D_ARC_X, top)]
    pts += [(D_ARC_X + r * math.sin(math.pi * i / steps), cy - r * math.cos(math.pi * i / steps)) for i in range(1, steps)]
    pts += [(D_ARC_X, bottom), (left, bottom)]
    return pts


def gradient_mask_values(size, p0, p1, scale, c0, c1):
    """An RGB image of a linear gradient c0 -> c1 along p0 -> p1 (design units), clamped outside it."""
    ramp = Image.new('RGB', (1, 256))
    ramp.putdata([tuple(round(a + (b - a) * i / 255) for a, b in zip(c0, c1)) for i in range(256)])
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    n = dx * dx + dy * dy
    # output pixel (x, y) -> t = ((x/scale - p0x) dx + (y/scale - p0y) dy) / n ; ramp row = 255 t
    a, b = 255 * dx / (scale * n), 255 * dy / (scale * n)
    c = -255 * (p0[0] * dx + p0[1] * dy) / n + 0.5
    return ramp.transform((size, size), Image.AFFINE, (0, 0, 0, a, b, c), resample=Image.BILINEAR)


def render(size, supersample=4):
    big = size * supersample
    s = big / 100.0
    img = Image.new('RGBA', (big, big), (0, 0, 0, 0))

    # rounded square with the vertical navy gradient
    bg = gradient_mask_values(big, (0, 0), (0, 100), s, BG_TOP, BG_BOTTOM).convert('RGBA')
    mask = Image.new('L', (big, big), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, big - 1, big - 1), radius=CORNER * s, fill=255)
    img.paste(bg, (0, 0), mask)

    # the D: outer outline minus its counter, filled with the diagonal blue gradient
    dmask = Image.new('L', (big, big), 0)
    dd = ImageDraw.Draw(dmask)
    dd.polygon([(x * s, y * s) for x, y in d_polygon(0)], fill=255)
    dd.polygon([(x * s, y * s) for x, y in d_polygon(D_STROKE)], fill=0)
    blue = gradient_mask_values(big, (D_LEFT, D_TOP), (D_ARC_X + (D_BOTTOM - D_TOP) / 2, D_BOTTOM), s, BLUE_A, BLUE_B).convert('RGBA')
    img.paste(blue, (0, 0), dmask)

    # halo: a radial alpha ramp, then the core and the specular highlight
    halo_px = int(ORB_HALO_R * 2 * s)
    cx, cy = ORB[0] * s, ORB[1] * s
    halo = Image.new('RGBA', (halo_px, halo_px))
    px = []
    for j in range(halo_px):
        for i in range(halo_px):
            f = min(1.0, math.hypot(i + 0.5 - halo_px / 2, j + 0.5 - halo_px / 2) / (halo_px / 2))
            for k in range(len(HALO_STOPS) - 1):
                f0, c0, a0 = HALO_STOPS[k]
                f1, c1, a1 = HALO_STOPS[k + 1]
                if f <= f1:
                    t = (f - f0) / (f1 - f0)
                    px.append(tuple(round(u + (v - u) * t) for u, v in zip(c0, c1)) + (round(255 * (a0 + (a1 - a0) * t)),))
                    break
    halo.putdata(px)
    img.alpha_composite(halo, (round(cx - halo_px / 2), round(cy - halo_px / 2)))
    core_px = int(ORB_CORE_R * 2 * s)
    core = Image.new('RGBA', (core_px, core_px))
    cp = []
    for j in range(core_px):
        for i in range(core_px):
            # lighter towards the upper left: t = 0 at (40%, 38%), 1 at the far edge
            t = min(1.0, math.hypot(i + 0.5 - core_px * 0.4, j + 0.5 - core_px * 0.38) / (core_px * 0.7))
            cp.append(tuple(round(u + (v - u) * t) for u, v in zip(CORE_A, CORE_B)) + (255,))
    core.putdata(cp)
    cm = Image.new('L', (core_px, core_px), 0)
    ImageDraw.Draw(cm).ellipse((0, 0, core_px - 1, core_px - 1), fill=255)
    img.paste(core, (round(cx - core_px / 2), round(cy - core_px / 2)), cm)
    sx, sy, sr = SPEC
    layer = Image.new('L', (big, big), 0)
    ImageDraw.Draw(layer).ellipse(((sx - sr) * s, (sy - sr) * s, (sx + sr) * s, (sy + sr) * s), fill=230)
    img.paste(Image.new('RGBA', (big, big), (255, 255, 255, 255)), (0, 0), layer)

    # premultiplied-safe downsample: keep the corners transparent
    return img.resize((size, size), Image.LANCZOS)


def main():
    here = Path(__file__).resolve().parents[2]
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('--out-dir', default=str(here / 'branding'))
    out = Path(ap.parse_args().out_dir)
    out.mkdir(parents=True, exist_ok=True)
    render(512).save(out / 'mark-512.png', optimize=True)
    render(256).save(out / 'logo-256.png', optimize=True)
    ico = render(256)
    ico.save(out / 'logo.ico', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (256, 256)])
    print(f'wrote {out / "mark-512.png"}, {out / "logo-256.png"}, {out / "logo.ico"}')


if __name__ == '__main__':
    main()
