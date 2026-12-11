# Other regions

Project Tiger supports one build today: **update 01.33, build `56578.17.04.12.1251.evil`**, confirmed with the US
release (CUSA00219). We want every region. A region works when its executable is that build, and tester setup checks
exactly that (the executable's size and SHA-256), not the title id. The title ids it knows are listed below; an id it
does not know is refused. One script tells you whether your region's executable is the same build, and its output is
safe to paste.

## Known so far

| Region / store | Title ID | Status |
|---|---|---|
| US | CUSA00219 | supported (update 01.33, build 56578); [PlayStation Store](https://store.playstation.com/en-us/product/UP0002-CUSA00219_00-DESTINYVANGUARD0) |
| Asia, English | CUSA00219 | the Asia English edition ("Destiny: The Collection (English Ver.)") is listed under the same title id: [PlayStation Store](https://store.playstation.com/en-hk/product/UP0002-CUSA00219_00-ASIAOLLECTION001); not yet compared |
| Europe | CUSA00568 | [PlayStation Store](https://store.playstation.com/en-om/product/EP0002-CUSA00568_00-DSTCOLLECTION001) (content id EP0002-CUSA00568); the final update 01.33 has the same executable as the US build (confirmed from a tester's `d1-dump-id` report, 5 Dec); the emulator accepts it from tester build 0.1.1 (fork PR 30) |
| Japan | CUSA01000 | content id JP9200-CUSA01000_00-DESTINYTHEGAME01 (public [ORBISPatches](https://orbispatches.com/CUSA01000) listing); setup and the emulator accept the title, and the executable check decides: if its update 01.33 is the same executable as the US and EU ones, it runs; not yet compared with a dump |

A dump that came as a base folder and an update (patch) folder is supported (see [TESTING.md](TESTING.md)): the base
holds the original files (category `gd`, VERSION 01.01, APP_VER 01.00 for Europe) and the update the final ones
(category `gp`, APP_VER 01.33). A Europe tester's report showed the base's executable is an older build (`41375.14.07.03.1501.live`,
not supported) while the update's executable is byte-identical to the supported US build (build 56578), so for a split dump
the update's `eboot.bin` is the one that counts. `d1-dump-id.ps1` prints a `pair:` line when it sees both folders.

The client patch is address-specific and names the repack's `APP_VER` (01.00); the emulator skips its byte lines when
that differs from the `APP_VER` of the `param.sfo` it loads, which for a split dump is the update's (01.33). On the supported
executable the contained boot (`Start-D1ContainedBoot.ps1`, so local and hosted sessions alike) therefore passes a copy
of the patch with every `AppVer="01.00"` set to the game's `APP_VER`, written into the run's own folder and logged on one
line (`client patch: AppVer set to ...`); when they already match, the original file is passed unchanged. Patches of another
game build (`AppVer="01.29"`) are never adjusted: their addresses are that build's.

The emulator checks the region too. The emulator fork applies its D1 fixes to the US title id (CUSA00219), and to the
Europe and Japan ones (CUSA00568, CUSA01000) when the loaded executable passes its build 56578 check (fork PR 30;
tester build 0.1.1 and later). Tester build 0.1.0's emulator knew only the US title id, so a copy from another region ran there
without the D1 fixes.

## What to run

You need a PS4 dump of your own copy (the `CUSAxxxxx` folder, or its parent; for a base + update dump, either folder or the
parent holding both) and PowerShell 7.3 or newer:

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

Open a [region report](https://github.com/p3n1cillin/project-tiger-source/issues/new?template=region-report.yml)
and paste the output, or paste it in the Discord help forum. Your PS4's firmware version is not needed.
If the verdict is "same build as the supported US build", setup accepts your dump (its executable is the
supported build), and the emulator in tester build 0.1.1 or later accepts the US, Europe and Japan title ids (see above). Otherwise the report tells us what
differs. The report also names the region of a known title id.

## TODO

- Emulator fork: the change to gate on any known Destiny 1 serial (`Core::IsDestiny1Serial`, fork branch
  `d1-region-serials`) is in review. Until it is merged and deployed, other regions do not start; nothing here claims
  Europe runs.
