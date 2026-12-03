# Other regions

D1 Reimagined supports one build today: **US CUSA00219, update 01.33, build `56578.17.04.12.1251.evil`**.
We want every region. Whether yours works depends on one question: is your region's executable the same
build? One script answers it, and its output is safe to paste.

## Known so far

| Region / store | Title ID | Status |
|---|---|---|
| US | CUSA00219 | supported (update 01.33, build 56578); [PlayStation Store](https://store.playstation.com/en-us/product/UP0002-CUSA00219_00-DESTINYVANGUARD0) |
| Asia, English | CUSA00219 | the Asia English edition ("Destiny: The Collection (English Ver.)") is listed under the same title id: [PlayStation Store](https://store.playstation.com/en-hk/product/UP0002-CUSA00219_00-ASIAOLLECTION001); not yet compared |
| Europe | CUSA00568 | [PlayStation Store](https://store.playstation.com/en-om/product/EP0002-CUSA00568_00-DSTCOLLECTION001) (content id EP0002-CUSA00568); not yet compared |
| Japan | unknown | not yet compared |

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
If the verdict is "same build as the supported US build", your region should already work with the tester
release ([docs/TESTING.md](TESTING.md)). Otherwise the report tells us what differs.
