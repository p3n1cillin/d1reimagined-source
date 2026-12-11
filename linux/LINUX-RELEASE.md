# Linux release

The Linux zip is the normal release with the Windows-only parts swapped for Linux ones. It is built from
a published release by `make-linux-release.sh`; nobody edits the zip by hand.

## What is swapped

| Windows release | Linux zip |
|---|---|
| `Destiny.exe` (launcher) | `Play-Linux.sh`, which starts `linux/d1-launcher.py` (Qt window) |
| `bin/pwsh/` | removed; `linux/d1-linux.sh` does the work |
| `bin/shadPS4/shadPS4.exe` | `bin/linux/shadPS4.AppImage` (built from `project-tiger-shadps4`, branch `d1`) |
| `bin/servers/*.exe` | `bin/linux/servers/*` (same six servers, built on Linux) |
| `SHA256SUMS.txt` | regenerated |

Everything else (`data`, `ps4`, `tools`, `macos/` helpers, docs) is kept as is. `RELEASE.txt` line 1 stays
unchanged: `d1-linux.sh` reads the release version from it. The script finds its helpers
(`d1-profile.py`, `d1-self-to-elf.py`, `mission1.env`) in `macos/`.

## Release mode

`d1-linux.sh` and `d1-launcher.py` detect the layout (`<root>/linux/`, `<root>/RELEASE.txt`,
`<root>/bin/linux/`) and then need no `linux.env`: servers and emulator come from `bin/linux/`, the
emulator is assumed to carry the contained network (`D1_EMU_CONTAINED=1`), the build step is skipped, and
the AppImage runs with `APPIMAGE_EXTRACT_AND_RUN=1` so FUSE is not needed. The user only chooses the game
folder (and pastes a tester key for hosted play), both on the launcher's Play tab. Old source/emulator paths in
`~/.config/d1reimagined/linux.env` are ignored in a release; a developer who wants their own build sets
`D1_USE_OWN=1` there (the Settings tab has a checkbox for it).

The contained network (emulator 0.1.11 on) means no root, no `/etc/hosts` edit and no `setcap`. If the
AppImage ever lacks it, set `D1_EMU_CONTAINED=0`; the older lab-network path then needs `net-up` and `setcap`.

## Building it

```
./make-linux-release.sh --base ProjectTiger-tester-X.zip --servers <dir with the 6 linux servers> \
    --appimage shadPS4.AppImage --emulator-commit <fork commit> --out ProjectTiger-linux-X.zip
```
`--emulator-commit` must be the commit the base's `RELEASE.txt` names ("Emulator commit ..."): the script refuses
another, and writes it into the "Linux build" line. `--allow-missing` builds a layout-only skeleton (never publish it).
CI: `.github/workflows/linux-release.yml` (manual run). It builds the servers with `RUSTFLAGS="-C link-arg=-latomic"`, reads
the version and emulator commit from the base zip, takes the AppImage from the emulator release of that commit (`d1-<sha7>`
if it exists, else `d1-latest` only while it is still that commit; any other fails the run), assembles
`ProjectTiger-linux-<version>.zip` with `SHA256SUMS-linux.txt` beside it, smoke-tests, and can attach both to the release.
Only the attach job can write to the repository.

## Keeping it updated (for maintainers and agents)

1. New source release: run the workflow with the new tags. Nothing else is needed unless step 2 applies.
2. If a release changes anything the script depends on, update `linux/d1-linux.sh` in the same PR:
   the `d1-relay client` flags, `D1_NET_*` names, `tools/launcher/session-base.env`, `macos/mission1.env`,
   `macos/d1-profile.py` arguments, the `sku_config.txt`/PS4 file layout, or `ps4/d1-server` binary names.
   Compare `macos/` and `tools/ps4_setup/` between releases first.
3. Emulator patches (mouse, FOV `IsReadablePtr`) belong in `project-tiger-shadps4`, not here.
4. Never ship game files, keys, install ids or personal paths. The assembly script refuses known cases;
   it is a guard, not a review.
5. Test by hand on one real Linux machine with a legitimate dump before publishing: orbit, then hosted.
   CI only proves the zip is well formed.

## Known limits

Linux is community-supported. The Linux zip has not been run against the project's servers by the
author of this layout in CI; hosted Mission 1 can crash at the tunnel after the first area (reported separately).

## Where the files live in the source repo

`linux/` at the repo root: `d1-linux.sh`, `d1-launcher.py`, `make-linux-release.sh`, `LINUX-RELEASE.md`
(the same folder name as in the zip, so the scripts behave the same in both). The workflow goes to
`.github/workflows/linux-release.yml`. If the scripts already sit in `macos/`, move them or adjust the paths in the workflow.

## The emulator and the system it runs on

The AppImage in the zip must come from the emulator's CI (built on Ubuntu 24.04, of the release's own emulator commit), not from a local build on a rolling
distribution: an emulator built on Fedora 45 needs glibc 2.44 and refuses to start on most other systems. The servers are built
on Ubuntu 22.04 by the workflow for the same reason. `d1-linux.sh` unpacks the AppImage once into `$D1_DATA/appimage/` and starts
its `AppRun`, so stopping the game really stops it.
