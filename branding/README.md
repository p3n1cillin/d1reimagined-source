# Branding

Project Tiger's logo is a plain typographic mark ("PT"), set in [Space Grotesk](https://github.com/floriankarsten/space-grotesk)
(Florian Karsten, SIL Open Font License 1.1; the font and its licence are in `fonts/`). It is **interim**: a community
artist is making the long-term logo, and it will replace this one.

- `logo.svg`: the mark. A rounded square (corner radius 22% of the side) in flat `#101424`, "PT" in Space Grotesk Bold
  (`#F2F0EA`), centred and lifted 3% of the side, and a flat `#4FA3FF` bar under it as wide as the text. No gradient,
  glow or shadow.
- `wordmark.svg`, `wordmark.png` (2400 x 600, transparent, 120 px left margin): "PROJECT TIGER" in Space Grotesk
  Medium, `#F2F0EA`. It is light text for dark backgrounds.
- `mark-512.png`: a 512 x 512 render of the mark. The emulator's Discord presence links to this file by URL, so the name
  stays. The launcher embeds it too (`tools/launcher/src/destiny.rc`) and draws it with `drawMark`.
- `logo-256.png`, `logo.ico` (16, 24, 32, 48, 64, 256): renders for the launcher (`Destiny.exe`'s icon).
- `fonts/SpaceGrotesk[wght].woff2`, `fonts/OFL.txt`: the variable font (wght 300 to 700) and its licence.

The SVGs hold the glyphs as outlined paths, not text, so they render without the font.

Colours: background `#101424`, text `#F2F0EA`, accent `#4FA3FF`.

## Regenerating

One script writes every file above, byte for byte the same each run. It needs Pillow and fontTools (with brotli, to read
the `.woff2`):

```sh
python tools/branding/render-mark.py
```

The earlier gradient "D" with an orb is gone from the tree and stays in git history.
