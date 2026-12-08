# SPDX-License-Identifier: GPL-2.0-or-later
"""tools/branding/render-mark.py renders the typographic mark deterministically and the committed branding files match it."""
import importlib.util
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FONT = ROOT / "branding" / "fonts" / "SpaceGrotesk[wght].woff2"
try:
    from PIL import Image
    import fontTools  # noqa: F401
    import brotli  # noqa: F401
except ImportError:  # optional: Pillow, fontTools and brotli
    Image = None


def load_script():
    spec = importlib.util.spec_from_file_location("render_mark", ROOT / "tools" / "branding" / "render-mark.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


@unittest.skipUnless(Image, "Pillow, fontTools or brotli is not installed")
class RenderLogo(unittest.TestCase):
    def test_the_font_and_its_licence_are_in_the_tree(self):
        self.assertTrue(FONT.is_file())
        self.assertIn("SIL OPEN FONT LICENSE", (ROOT / "branding" / "fonts" / "OFL.txt").read_text(encoding="utf-8").upper())

    def test_renders_match_the_committed_files_pixel_for_pixel_within_a_tolerance(self):
        # Decoded pixels, not file bytes: another Pillow or zlib may write different PNG bytes for the same picture.
        mod = load_script()
        for name, fresh in (("mark-512.png", mod.render(512)), ("logo-256.png", mod.render(256)), ("wordmark.png", mod.render_wordmark())):
            with Image.open(ROOT / "branding" / name) as committed:
                self.assertEqual(committed.size, fresh.size, name)
                a, b = fresh.convert("RGBA").tobytes(), committed.convert("RGBA").tobytes()
            worst = max(abs(x - y) for x, y in zip(a, b))
            self.assertLessEqual(worst, 3, f"{name}: largest channel difference {worst}")

    def test_the_mark_is_flat_with_transparent_corners_and_the_icon_sizes(self):
        with Image.open(ROOT / "branding" / "mark-512.png") as im:
            self.assertEqual(im.size, (512, 512))
            rgba = im.convert("RGBA")
        self.assertEqual(rgba.getpixel((0, 0))[3], 0)
        self.assertEqual(rgba.getpixel((5, 256)), (0x10, 0x14, 0x24, 255))
        self.assertEqual(rgba.getpixel((256, 256 + 120))[:3], (0x4F, 0xA3, 0xFF))  # the bar
        colours = {c for _, c in rgba.getcolors(maxcolors=1 << 20) if c[3] == 255}
        # flat fills plus anti-aliased edges only: the three solid colours dominate
        self.assertGreater(sum(n for n, c in rgba.getcolors(maxcolors=1 << 20) if c[:3] in ((0x10, 0x14, 0x24), (0xF2, 0xF0, 0xEA), (0x4F, 0xA3, 0xFF))), 512 * 512 * 0.9)
        self.assertTrue(colours)
        with Image.open(ROOT / "branding" / "logo.ico") as ico:
            self.assertEqual(sorted(ico.info["sizes"]), [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (256, 256)])

    def test_the_wordmark_png_layout(self):
        with Image.open(ROOT / "branding" / "wordmark.png") as im:
            self.assertEqual(im.size, (2400, 600))
            box = im.convert("RGBA").getchannel("A").getbbox()
        self.assertLessEqual(abs(box[0] - 120), 1)
        self.assertLessEqual(abs((box[1] + box[3]) / 2 - 300), 2)

    def test_the_render_is_deterministic(self):
        mod = load_script()
        self.assertEqual(mod.render(128).tobytes(), mod.render(128).tobytes())
        self.assertEqual(mod.logo_svg(), mod.logo_svg())
        self.assertEqual(mod.wordmark_svg(), mod.wordmark_svg())

    def test_the_svgs_are_the_scripts_output_with_outlined_glyphs(self):
        mod = load_script()
        for name, text in (("logo.svg", mod.logo_svg()), ("wordmark.svg", mod.wordmark_svg())):
            svg = (ROOT / "branding" / name).read_text(encoding="utf-8")
            self.assertEqual(svg, text, name)
            self.assertNotIn("<text", svg)
            self.assertNotIn("href", svg)
            self.assertNotIn("Gradient", svg)
            for number in re.findall(r"-?\d+\.\d+", svg):
                self.assertLessEqual(len(number.split(".")[1]), 2, number)


if __name__ == "__main__":
    unittest.main()
