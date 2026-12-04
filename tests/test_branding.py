# SPDX-License-Identifier: GPL-2.0-or-later
"""tools/branding/render-mark.py renders the logo deterministically and its sizes are the ones the launcher embeds."""
import importlib.util
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
try:
    from PIL import Image
except ImportError:  # Pillow is optional
    Image = None


@unittest.skipUnless(Image, "Pillow is not installed")
class RenderLogo(unittest.TestCase):
    def test_outputs_are_reproducible_and_match_the_committed_files(self):
        spec = importlib.util.spec_from_file_location("render_mark", ROOT / "tools" / "branding" / "render-mark.py")
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        import sys
        with tempfile.TemporaryDirectory() as tmp:
            argv = sys.argv
            sys.argv = ["render-mark.py", "--out-dir", tmp]
            try:
                mod.main()
            finally:
                sys.argv = argv
            for name in ("mark-512.png", "logo-256.png", "logo.ico"):
                self.assertEqual((Path(tmp) / name).read_bytes(), (ROOT / "branding" / name).read_bytes(), name)
        with Image.open(ROOT / "branding" / "mark-512.png") as im:
            self.assertEqual(im.size, (512, 512))
            self.assertEqual(im.getpixel((0, 0))[3], 0)  # the corner is transparent
        with Image.open(ROOT / "branding" / "logo.ico") as ico:
            self.assertEqual(sorted(ico.info["sizes"]), [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (256, 256)])

    def test_the_svg_has_no_external_references(self):
        svg = (ROOT / "branding" / "logo.svg").read_text(encoding="utf-8")
        self.assertNotIn("href", svg)
        self.assertNotIn("http://www.w3.org/1999/xlink", svg)


if __name__ == "__main__":
    unittest.main()
