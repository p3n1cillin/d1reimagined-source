# Other regions

D1 Reimagined supports one build today: **update 01.33, build `56578.17.04.12.1251.evil`**, confirmed with the US
release (CUSA00219). We want every region. A region works when its executable is that build, and tester setup checks
exactly that (the executable's size and SHA-256), not the title id. The title ids it knows are listed below; an id it
does not know is refused. One script tells you whether your region's executable is the same build, and its output is
safe to paste.

## Known so far

| Region / store | Title ID | Status |
|---|---|---|
| US | CUSA00219 | supported (update 01.33, build 56578); [PlayStation Store](https://store.playstation.com/en-us/product/UP0002-CUSA00219_00-DESTINYVANGUARD0) |
| Asia, English | CUSA00219 | the Asia English edition ("Destiny: The Collection (English Ver.)") is listed under the same title id: [PlayStation Store](https://store.playstation.com/en-hk/product/UP0002-CUSA00219_00-ASIAOLLECTION001); not yet compared |
| Europe | CUSA00568 | [PlayStation Store](https://store.playstation.com/en-om/product/EP0002-CUSA00568_00-DSTCOLLECTION001) (content id EP0002-CUSA00568); accepted if its executable matches the supported build (not yet confirmed with a dump) |
| Japan | unknown | not yet compared; its title id is not known, so setup refuses it until the id is added to the one table (`tools/ps4_setup/D1Sfo.ps1`, and the launcher's copy in `tools/launcher/src/setup.cpp`) |

The emulator is a separate step: the emulator fork gates on the game's serial, so a region other than the US one also
needs the emulator updated before it can start, even when setup accepts the dump.

## What to run

You need a PS4 dump of your own copy (the `CUSAxxxxx` folder, or its parent) and PowerShell 7.3 or newer:

```powershell
pwsh tools\ps4_setup\d1-dump-id.ps1 -Dump <your dump folder>
pwsh tools\ps4_setup\d1-dump-id.ps1 -Dump <your dump folder> -Json    # the same, as JSON
```

It reads files and prints; it changes nothing, needs no administrator rights and uses no network.

## What it prints

- From `sce_sys\param.sfo`: the title id, the publisher prefix and title part of the content id plus its
  16-character label, the version, `APP_VER`, the category and the game's name (all public store information).
- For `eboot.bin`: its size, SHA-256 and a summary of its SELF header (segments, how many are encrypted or compressed).
- If `eboot.bin` is not encrypted or compressed: the size and SHA-256 of the plain ELF inside, its loadable
  segments (offsets and sizes), and any build-label strings such as `56578.17.04.12.1251.evil`.
- The verdict against our build: "same build as the supported US build", "same build label, different binary",
  or "different build".
- The number and total size of the files in `packages\`.

It prints no file contents, keys, account ids or paths (your folder shows as `<dump>`). Nothing from your dump is
copied anywhere. This tool does not decrypt anything: an encrypted or compressed `eboot.bin` is not converted and cannot be
compared; the report says so, and you can still send it.

## How to send it

Open a [region report](https://github.com/p3n1cillin/d1reimagined-source/issues/new?template=region-report.yml)
and paste the output, or paste it in the Discord help forum. Your PS4's firmware version is not needed.
If the verdict is "same build as the supported US build", setup accepts your dump (its executable is the
supported build); the emulator also has to accept your region's serial (see above). Otherwise the report tells us what
differs. The report also names the region of a known title id.

## TODO

- Emulator fork: gate on the game's executable or accept the Europe serial (CUSA00568) as well as CUSA00219, so a
  region setup accepts also starts. Until then Europe does not start even with a matching executable.
- `tools/ps4_setup/d1-full-game.ps1` (the start-time readiness check) could name a known region on a pin failure the way
  `d1-tester-setup.ps1` now does (`Get-D1RegionNote`).
