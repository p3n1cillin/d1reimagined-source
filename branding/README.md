# Branding

- `logo.svg`: the D1 Reimagined logo, a rounded dark-navy square with a bold blue geometric "D" and a glowing white orb in
  its counter.
- `mark-512.png`: a 512 x 512 render of it. The emulator's Discord presence links to this file by URL, so the name stays.
- `logo-256.png`, `logo.ico` (16, 24, 32, 48, 64, 256): renders for the launcher (`Destiny.exe`'s icon).

**This is a recreation.** It is the project's own logo, the one used on the project's Discord server, rebuilt as a clean
vector from a small (60 px) screenshot of it until the original file is supplied. It is not the original artwork and will
be replaced by it.
The earlier two-path mark (`mark.svg`) is gone from the tree and stays in git history.

The geometry is defined once in `tools/branding/render-mark.py`, mirrored in `logo.svg` and in `tools/launcher/src/ui_draw.cpp`
(`drawMark`). Regenerate the PNGs and the icon, byte for byte the same each time (needs Pillow):

```sh
python tools/branding/render-mark.py
```
