# SPDX-License-Identifier: GPL-2.0-or-later
"""tools/branding/render-mark.py renders the logo deterministically and its sizes are the ones the launcher embeds."""
import importlib.util
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
try:
    from PIL import Image
except ImportError:  # Pillow is optional
    Image = None


def load_script():
    spec = importlib.util.spec_from_file_location("render_mark", ROOT / "tools" / "branding" / "render-mark.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


@unittest.skipUnless(Image, "Pillow is not installed")
class RenderLogo(unittest.TestCase):
    def test_renders_match_the_committed_files_pixel_for_pixel_within_a_tolerance(self):
        # Decoded pixels, not file bytes: another Pillow or zlib may write different PNG bytes for the same picture.
        mod = load_script()
        for name, size in (("mark-512.png", 512), ("logo-256.png", 256)):
            fresh = mod.render(size)
            with Image.open(ROOT / "branding" / name) as committed:
                self.assertEqual(committed.size, (size, size), name)
                a, b = fresh.convert("RGBA").tobytes(), committed.convert("RGBA").tobytes()
            worst = max(abs(x - y) for x, y in zip(a, b))
            self.assertLessEqual(worst, 3, f"{name}: largest channel difference {worst}")

    def test_the_committed_logo_has_transparent_corners_and_the_icon_sizes(self):
        with Image.open(ROOT / "branding" / "mark-512.png") as im:
            self.assertEqual(im.size, (512, 512))
            self.assertEqual(im.convert("RGBA").getpixel((0, 0))[3], 0)
        with Image.open(ROOT / "branding" / "logo.ico") as ico:
            self.assertEqual(sorted(ico.info["sizes"]), [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (256, 256)])

    def test_the_render_is_deterministic(self):
        mod = load_script()
        self.assertEqual(mod.render(128).tobytes(), mod.render(128).tobytes())

    def test_the_svg_numbers_are_the_scripts_constants(self):
        mod = load_script()
        svg = (ROOT / "branding" / "logo.svg").read_text(encoding="utf-8")
        self.assertNotIn("href", svg)
        self.assertNotIn("http://www.w3.org/1999/xlink", svg)
        bar, bowl = mod.D_LEFT, (mod.D_BOTTOM - mod.D_TOP) / 2
        stroke = mod.D_STROKE
        top, bottom, arc = mod.D_TOP, mod.D_BOTTOM, mod.D_ARC_X
        outer = f"M{bar:g} {top:g}H{arc:g}A{bowl:g} {bowl:g} 0 0 1 {arc:g} {bottom:g}H{bar:g}Z"
        inner_r = bowl - stroke
        inner = (f"M{bar + stroke:g} {top + stroke:g}H{arc:g}A{inner_r:g} {inner_r:g} 0 0 1 {arc:g} {bottom - stroke:g}H{bar + stroke:g}Z")
        self.assertIn(outer + inner, svg)
        self.assertIn(f'rx="{mod.CORNER:g}"', svg)
        ox, oy = mod.ORB
        self.assertIn(f'<circle cx="{ox:g}" cy="{oy:g}" r="{mod.ORB_HALO_R:g}"', svg)
        self.assertIn(f'<circle cx="{ox:g}" cy="{oy:g}" r="{mod.ORB_CORE_R:g}"', svg)
        sx, sy, sr = mod.SPEC
        self.assertIn(f'cx="{sx:g}" cy="{sy:g}" r="{sr:g}"', svg)
        self.assertIn(f'x1="{bar:g}" y1="{top:g}" x2="{arc + bowl:g}" y2="{bottom:g}"', svg)


if __name__ == "__main__":
    unittest.main()
