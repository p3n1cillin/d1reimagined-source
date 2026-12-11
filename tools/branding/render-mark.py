# SPDX-License-Identifier: GPL-2.0-or-later
"""Render the Project Tiger logo and wordmark from Space Grotesk (SIL OFL 1.1, branding/fonts/).

Usage:  python tools/branding/render-mark.py [--out-dir branding]

The mark is a plain typographic one: "PT" in Space Grotesk Bold, off-white, centred on a flat dark rounded square, with a
flat blue bar under it. No gradient, glow or shadow. The wordmark is "PROJECT TIGER" in Space Grotesk Medium.
This is an INTERIM mark: it stands in until a community artist's logo replaces it.

One run writes logo.svg, wordmark.svg, mark-512.png, logo-256.png, logo.ico (16, 24, 32, 48, 64, 256) and wordmark.png.
The SVGs hold the glyphs as outlined paths (no <text>), so they render without the font. Output is deterministic: the same
bytes on every run. branding/mark-512.png keeps its name because the emulator's Discord presence links to it by URL.
Needs fontTools (with brotli, for the .woff2) and Pillow.
"""
import argparse
from pathlib import Path

from fontTools.pens.basePen import BasePen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image, ImageChops, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
FONT = ROOT / 'branding' / 'fonts' / 'SpaceGrotesk[wght].woff2'

# --- design (fractions of the mark's side) ----------------------------------------------------------------------
BG = (0x10, 0x14, 0x24)                  # #101424
FG = (0xF2, 0xF0, 0xEA)                  # #F2F0EA
ACCENT = (0x4F, 0xA3, 0xFF)              # #4FA3FF
CORNER = 0.22                            # corner radius
FONT_SIZE = 0.56                         # em size of the "PT" text
LIFT = 0.03                              # the text is shifted up by this
BAR_H = 0.035                            # the bar's height
BAR_GAP = 0.06                           # from the text's ink bottom to the bar
MARK_TEXT, MARK_WGHT = 'PT', 700
WORD_TEXT, WORD_WGHT = 'PROJECT TIGER', 500
WORD_W, WORD_H, WORD_MARGIN, WORD_SIZE = 2400, 600, 120, 220
SVG_SIDE = 1024                          # the mark's SVG user units
ICO_SIZES = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (256, 256)]
SUPERSAMPLE = 8


def num(v):
    """A number rounded to 2 decimals, without trailing zeros: stable bytes."""
    s = f'{v:.2f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


class Flatten(BasePen):
    """Collects each contour as a polyline (curves split into straight pieces)."""

    def __init__(self, glyph_set, steps=12):
        super().__init__(glyph_set)
        self.contours, self.steps, self._cur = [], steps, None

    def _moveTo(self, p):
        self._cur = [p]

    def _lineTo(self, p):
        self._cur.append(p)

    def _curveToOne(self, p1, p2, p3):
        p0, n = self._getCurrentPoint(), self.steps
        for i in range(1, n + 1):
            t = i / n
            u = 1 - t
            self._cur.append((u**3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t**3 * p3[0],
                              u**3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t**3 * p3[1]))

    def _qCurveToOne(self, p1, p2):
        p0, n = self._getCurrentPoint(), self.steps
        for i in range(1, n + 1):
            t = i / n
            u = 1 - t
            self._cur.append((u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]))

    def _closePath(self):
        if self._cur and len(self._cur) > 2:
            self.contours.append(self._cur)
        self._cur = None

    _endPath = _closePath


class Face:
    """Space Grotesk at one weight: glyph outlines laid out left to right (no kerning), in font units."""

    def __init__(self, wght):
        font = TTFont(str(FONT))
        font.flavor = None
        self.font = instantiateVariableFont(font, {'wght': wght})
        self.upm = self.font['head'].unitsPerEm
        self.cmap = self.font.getBestCmap()
        self.glyphs = self.font.getGlyphSet()
        self.hmtx = self.font['hmtx']

    def layout(self, text):
        """[(glyph name, x offset in font units)] and the ink box (xmin, ymin, xmax, ymax), y up."""
        x, items, box = 0, [], None
        for ch in text:
            name = self.cmap[ord(ch)]
            items.append((name, x))
            bp = BoundsPen(self.glyphs)
            self.glyphs[name].draw(bp)
            if bp.bounds:
                b = (bp.bounds[0] + x, bp.bounds[1], bp.bounds[2] + x, bp.bounds[3])
                box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
            x += self.hmtx[name][0]
        return items, box

    def draw(self, items, pen, scale, ox, oy):
        """Draws the glyphs into `pen`; (ox, oy) is the output position of font unit (0, 0), y flipped to down."""
        for name, x in items:
            self.glyphs[name].draw(TransformPen(pen, (scale, 0, 0, -scale, ox + x * scale, oy)))

    def svg_path(self, items, scale, ox, oy):
        pen = SVGPathPen(self.glyphs, ntos=num)
        self.draw(items, pen, scale, ox, oy)
        return pen.getCommands()

    def mask(self, items, scale, ox, oy, size, factor):
        """An 'L' mask `size` pixels square (or a (w, h) pair), `factor` times the output scale, of the glyphs (non-zero fill)."""
        w, h = size if isinstance(size, tuple) else (size, size)
        pen = Flatten(self.glyphs)
        self.draw(items, pen, scale * factor, ox * factor, oy * factor)
        outer, holes = Image.new('L', (w * factor, h * factor), 0), Image.new('L', (w * factor, h * factor), 0)
        for c in pen.contours:
            area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(c, c[1:] + c[:1]))
            # TrueType outers run clockwise (y up); after the y flip that is a positive area here, and a hole is negative
            ImageDraw.Draw(outer if area > 0 else holes).polygon(c, fill=255)
        return ImageChops.subtract(outer, holes)


def mark_geometry(side=1.0):
    """Everything placed, in units of `side`: the text's origin and scale and the bar's rectangle."""
    face = Face(MARK_WGHT)
    items, box = face.layout(MARK_TEXT)
    scale = FONT_SIZE * side / face.upm
    ink_w, ink_h = (box[2] - box[0]) * scale, (box[3] - box[1]) * scale
    left = (side - ink_w) / 2
    top = (side - ink_h) / 2 - LIFT * side
    ox, oy = left - box[0] * scale, top + box[3] * scale          # font unit (0, 0), y down
    bar = (left, top + ink_h + BAR_GAP * side, left + ink_w, top + ink_h + BAR_GAP * side + BAR_H * side)
    return face, items, scale, ox, oy, bar


def render(size):
    """The mark as a size x size RGBA image (transparent outside the rounded square)."""
    face, items, scale, ox, oy, bar = mark_geometry(float(size))
    f = SUPERSAMPLE
    big = size * f
    img = Image.new('RGBA', (big, big), BG + (0,))               # the transparent corners carry the fill colour: no dark fringe
    rr = Image.new('L', (big, big), 0)
    ImageDraw.Draw(rr).rounded_rectangle((0, 0, big - 1, big - 1), radius=CORNER * big, fill=255)
    img.paste(Image.new('RGBA', (big, big), BG + (255,)), (0, 0), rr)
    img.paste(Image.new('RGBA', (big, big), FG + (255,)), (0, 0), face.mask(items, scale, ox, oy, size, f))
    bm = Image.new('L', (big, big), 0)
    ImageDraw.Draw(bm).rectangle((bar[0] * f, bar[1] * f, bar[2] * f - 1, bar[3] * f - 1), fill=255)
    img.paste(Image.new('RGBA', (big, big), ACCENT + (255,)), (0, 0), bm)
    return img.resize((size, size), Image.BOX)


def wordmark_layout():
    face = Face(WORD_WGHT)
    items, box = face.layout(WORD_TEXT)
    scale = WORD_SIZE / face.upm
    ox = WORD_MARGIN - box[0] * scale
    oy = WORD_H / 2 + (box[1] + box[3]) / 2 * scale               # the ink box is centred vertically
    return face, items, scale, ox, oy


def render_wordmark():
    face, items, scale, ox, oy = wordmark_layout()
    f = 4
    img = Image.new('RGBA', (WORD_W * f, WORD_H * f), FG + (0,))
    img.paste(Image.new('RGBA', img.size, FG + (255,)), (0, 0), face.mask(items, scale, ox, oy, (WORD_W, WORD_H), f))
    return img.resize((WORD_W, WORD_H), Image.BOX)


def hex_colour(c):
    return '#%02X%02X%02X' % c


def logo_svg():
    side = float(SVG_SIDE)
    face, items, scale, ox, oy, bar = mark_geometry(side)
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d">\n'
            '<title>Project Tiger</title>\n'
            '<rect width="%d" height="%d" rx="%s" fill="%s"/>\n'
            '<path d="%s" fill="%s"/>\n'
            '<rect x="%s" y="%s" width="%s" height="%s" fill="%s"/>\n'
            '</svg>\n') % (SVG_SIDE, SVG_SIDE, SVG_SIDE, SVG_SIDE, SVG_SIDE, SVG_SIDE, num(CORNER * side), hex_colour(BG),
                           face.svg_path(items, scale, ox, oy), hex_colour(FG),
                           num(bar[0]), num(bar[1]), num(bar[2] - bar[0]), num(bar[3] - bar[1]), hex_colour(ACCENT))


def wordmark_svg():
    face, items, scale, ox, oy = wordmark_layout()
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d">\n'
            '<title>Project Tiger</title>\n'
            '<path d="%s" fill="%s"/>\n'
            '</svg>\n') % (WORD_W, WORD_H, WORD_W, WORD_H, face.svg_path(items, scale, ox, oy), hex_colour(FG))


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('--out-dir', default=str(ROOT / 'branding'))
    out = Path(ap.parse_args().out_dir)
    out.mkdir(parents=True, exist_ok=True)
    (out / 'logo.svg').write_text(logo_svg(), encoding='utf-8', newline='\n')
    (out / 'wordmark.svg').write_text(wordmark_svg(), encoding='utf-8', newline='\n')
    render(512).save(out / 'mark-512.png', optimize=True)
    render(256).save(out / 'logo-256.png', optimize=True)
    render(256).save(out / 'logo.ico', sizes=ICO_SIZES)
    render_wordmark().save(out / 'wordmark.png', optimize=True)
    print(f'wrote logo.svg, wordmark.svg, mark-512.png, logo-256.png, logo.ico, wordmark.png in {out}')


if __name__ == '__main__':
    main()
