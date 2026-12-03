# SPDX-License-Identifier: GPL-2.0-or-later
"""Render branding/mark.svg to branding/mark-512.png (the Discord presence image).

Usage:  python tools/branding/render-mark.py [--svg branding/mark.svg] [--out branding/mark-512.png]

Needs Pillow. The SVG is read for its two <path> elements only (fill, fill-rule, and path data made of
M/m/H/h/V/v/L/l/Z commands); the mark is drawn at its own colours on an opaque #15171c square, with a margin,
supersampled 4x and downsampled for anti-aliasing.
"""
import argparse
import re
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

SIZE = 512
SUPER = 4
MARGIN = 0.08          # fraction of the image left empty on every side
BACKGROUND = (0x15, 0x17, 0x1C, 255)


def parse_paths(svg_text):
    """Return [(fill_rgb, fill_rule, [subpaths])]; each subpath is a list of (x, y) in viewBox units."""
    out = []
    for m in re.finditer(r'<path\b([^>]*)/>', svg_text):
        attrs = dict(re.findall(r'([\w-]+)="([^"]*)"', m.group(1)))
        fill = attrs['fill'].lstrip('#')
        rgb = tuple(int(fill[i:i + 2], 16) for i in (0, 2, 4))
        out.append((rgb, attrs.get('fill-rule', 'nonzero'), parse_d(attrs['d'])))
    return out


def parse_d(d):
    subpaths, cur, x, y, start = [], [], 0.0, 0.0, (0.0, 0.0)
    for cmd, args in re.findall(r'([MmHhVvLlZz])([^MmHhVvLlZz]*)', d):
        nums = [float(n) for n in re.findall(r'-?\d*\.?\d+', args)]
        if cmd in 'Zz':
            if cur:
                subpaths.append(cur)
            cur, x, y = [], start[0], start[1]
            continue
        i = 0
        first = True
        while i < len(nums) or first:
            rel = cmd.islower()
            c = cmd.upper()
            if c in 'ML':
                nx, ny = nums[i], nums[i + 1]
                x, y = (x + nx, y + ny) if rel else (nx, ny)
                i += 2
            elif c == 'H':
                x = x + nums[i] if rel else nums[i]
                i += 1
            else:  # V
                y = y + nums[i] if rel else nums[i]
                i += 1
            if c == 'M' and first:
                if cur:
                    subpaths.append(cur)
                cur, start = [], (x, y)
            cur.append((x, y))
            first = False
            if c == 'M':
                cmd = 'l' if rel else 'L'   # further pairs after M are implicit lineto
    if cur:
        subpaths.append(cur)
    return subpaths


def fill_evenodd(size, subpaths, scale, offset):
    """A mask with the subpaths filled even-odd (XOR of each subpath polygon)."""
    mask = Image.new('1', (size, size), 0)
    for sp in subpaths:
        layer = Image.new('1', (size, size), 0)
        ImageDraw.Draw(layer).polygon([(offset + px * scale, offset + py * scale) for px, py in sp], fill=1)
        mask = ImageChops.logical_xor(mask, layer)
    return mask


def main():
    here = Path(__file__).resolve().parents[2]
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('--svg', default=str(here / 'branding' / 'mark.svg'))
    ap.add_argument('--out', default=str(here / 'branding' / 'mark-512.png'))
    a = ap.parse_args()

    big = SIZE * SUPER
    img = Image.new('RGBA', (big, big), BACKGROUND)
    scale = big * (1 - 2 * MARGIN) / 64.0
    offset = big * MARGIN
    for rgb, rule, subpaths in parse_paths(Path(a.svg).read_text(encoding='utf-8')):
        if rule == 'evenodd':
            mask = fill_evenodd(big, subpaths, scale, offset)
        else:
            mask = Image.new('1', (big, big), 0)
            dr = ImageDraw.Draw(mask)
            for sp in subpaths:
                dr.polygon([(offset + px * scale, offset + py * scale) for px, py in sp], fill=1)
        img.paste(Image.new('RGBA', (big, big), rgb + (255,)), (0, 0), mask)
    img.resize((SIZE, SIZE), Image.LANCZOS).convert('RGB').save(a.out, optimize=True)
    print(f'wrote {a.out}')


if __name__ == '__main__':
    main()
