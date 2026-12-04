# Branding

- `logo.svg`: the D1 Reimagined logo, a rounded dark-navy square with a bold blue geometric "D" and a glowing white orb in
  its counter.
- `mark-512.png`: a 512 x 512 render of it. The emulator's Discord presence links to this file by URL, so the name stays.
- `logo-256.png`, `logo.ico` (16, 24, 32, 48, 64, 256): renders for the launcher (`Destiny.exe`'s icon).

**This is a recreation.** It is a clean vector rebuilt from a description of the logo the D1 Reimagined Discord server uses
(only a 60 px screenshot was available), not the original artwork. It will be replaced when the original file is supplied.
The earlier two-path mark (`mark.svg`) is gone from the tree and stays in git history.

The geometry is defined once in `tools/branding/render-mark.py`, mirrored in `logo.svg` and in `tools/launcher/src/ui_draw.cpp`
(`drawMark`). Regenerate the PNGs and the icon, byte for byte the same each time (needs Pillow):

```sh
python tools/branding/render-mark.py
```
