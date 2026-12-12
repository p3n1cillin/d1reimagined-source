#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
# SPDX-License-Identifier: GPL-2.0-or-later
# make-macos-release.sh: turn a Windows tester release into the macOS release zip.
#
#   make-macos-release.sh --base <release folder or .zip> --servers <dir> --emulator <dir> [--out <zip>]
#
#   --base      the normal (Windows) release. Everything in it is kept except the Windows-only parts.
#   --servers   macOS (arm64) builds of d1-activity-host, d1-oracle, d1-pkg, d1-relay, d1-responder, shadnet-server
#   --emulator  folder holding the unpacked emulator zip (shadps4-d1-macos.zip): the x86_64 `shadps4` program and
#               its Vulkan files (libvulkan*.dylib, *.json). It may sit in a sub-folder; it is found by name.
#   --macos-src folder with d1-mac.sh, d1-profile.py, d1-self-to-elf.py, mission1.env, README.md, MACOS-RELEASE.md and
#               Play-macOS.command (default: the folder this script is in). They replace the base's own macos/ files,
#               so an older base still gets the current runner.
#   --emulator-commit the fork commit the emulator was built from; it must be the one the base's RELEASE.txt names
#                     ("Emulator commit ...: <sha>"), and it goes into the "macOS build" line
#   --emulator-note   free text for a "macOS emulator" line (e.g. which release the emulator came from)
#   --allow-missing   build a skeleton without servers or emulator (for layout checks only; never publish it)
#
# Dropped from the base: Destiny.exe, bin/pwsh, bin/shadPS4, bin/servers/*.exe.
# Added: bin/macos/ (shadps4 and its Vulkan files), bin/macos/servers/, Play-macOS.command, MACOS-RELEASE.md,
#        and the current macos/ runner files. RELEASE.txt gains a "macOS build" line (line 1 stays as it was).
#        SHA256SUMS.txt is regenerated.
# No game files, keys or credentials are ever copied: the script refuses if it finds any.
# (help: lines 4-22)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
base=""; servers=""; emu=""; out=""; msrc="$HERE"; allow=0; enote=""; ecommit=""
while [[ $# -gt 0 ]]; do
    case "$1" in --base|--servers|--emulator|--out|--macos-src|--emulator-note|--emulator-commit)
        [[ $# -ge 2 ]] || { echo "make-macos-release: $1 needs a value (see --help)" >&2; exit 2; } ;; esac
    case "$1" in
        --base) base="$2"; shift 2 ;; --servers) servers="$2"; shift 2 ;; --emulator) emu="$2"; shift 2 ;;
        --out) out="$2"; shift 2 ;; --macos-src) msrc="$2"; shift 2 ;; --allow-missing) allow=1; shift ;; --emulator-note) enote="$2"; shift 2 ;;
        --emulator-commit) ecommit="$2"; shift 2 ;;
        -h|--help) sed -n '4,22p' "$0"; exit 0 ;;
        *) echo "unknown option: $1" >&2; exit 2 ;;
    esac
done
die() { echo "make-macos-release: $*" >&2; exit 1; }
[[ -n "$base" ]] || die "--base is required"
for f in d1-mac.sh d1-profile.py d1-self-to-elf.py mission1.env Play-macOS.command; do [[ -f "$msrc/$f" ]] || die "missing $msrc/$f"; done
need_bins=(d1-activity-host d1-oracle d1-pkg d1-relay d1-responder shadnet-server)
emubin=""
if [[ $allow -eq 0 ]]; then
    [[ -d "$servers" ]] || die "--servers <dir> is required"
    for b in "${need_bins[@]}"; do [[ -f "$servers/$b" ]] || die "missing: $servers/$b"; done
    [[ -d "$emu" ]] || die "--emulator <dir> is required"
    emubin="$(find "$emu" -type f -name shadps4 | head -n 1)"
    [[ -n "$emubin" ]] || die "no shadps4 program in $emu"
fi
work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
if [[ -f "$base" ]]; then
    zipabs="$(cd "$(dirname "$base")" && pwd)/$(basename "$base")"
    mkdir "$work/in"; ( cd "$work/in" && unzip -q "$zipabs" )
    # a zip may hold one top folder: step into it
    n=$(find "$work/in" -mindepth 1 -maxdepth 1 | wc -l)
    if [[ $n -eq 1 && -d "$(find "$work/in" -mindepth 1 -maxdepth 1)" && ! -f "$work/in/RELEASE.txt" ]]; then
        src="$(find "$work/in" -mindepth 1 -maxdepth 1)"; else src="$work/in"; fi
else src="$base"; fi
[[ -f "$src/RELEASE.txt" ]] || die "$src has no RELEASE.txt: not a release"
ver="$(head -n1 "$src/RELEASE.txt" | sed -E 's/^(Project Tiger|D1 Reimagined) tester release //')"
# the emulator must be of the release's own emulator commit
bcommit="$(sed -n 's/^Emulator commit ([^)]*): *\([0-9a-f]\{7,40\}\).*/\1/p' "$src/RELEASE.txt" | head -n1)"
if [[ -n "$ecommit" ]]; then
    [[ -n "$bcommit" ]] || die "the base's RELEASE.txt names no emulator commit to check --emulator-commit against"
    n=${#bcommit}; (( ${#ecommit} < n )) && n=${#ecommit}
    [[ "${ecommit:0:n}" == "${bcommit:0:n}" ]] || die "--emulator-commit $ecommit is not the release's emulator commit $bcommit"
elif [[ $allow -eq 0 ]]; then
    echo "make-macos-release: note: no --emulator-commit; the emulator is not checked against the release's emulator commit ${bcommit:-?}" >&2
fi
name="ProjectTiger-macos-${ver}"
dst="$work/$name"
mkdir "$dst"
# copy everything except the Windows-only parts and anything that must not ship
( cd "$src" && tar -cf - --exclude=./Destiny.exe --exclude=./bin/pwsh --exclude=./bin/shadPS4 --exclude=./bin/servers \
      --exclude=./SHA256SUMS.txt --exclude='*.pkg' --exclude=eboot.bin --exclude='*.key' --exclude='tester-key*' . ) | ( cd "$dst" && tar -xf - )
# refuse to ship anything that looks like game data or a credential
bad=$(find "$dst" \( -name 'eboot.bin' -o -name 'sku_config.txt' -o -name '*.pkg' -o -name 'tester-key*' -o -name 'install-id*' \) | head -5)
[[ -z "$bad" ]] || die "refusing to ship: $bad"
# the current runner replaces the base's own macos/ files
mkdir -p "$dst/macos" "$dst/bin/macos/servers"
for f in d1-mac.sh d1-profile.py d1-self-to-elf.py mission1.env README.md Play-macOS.command; do
    [[ -f "$msrc/$f" ]] || continue
    case "$f" in *.sh|*.command|*.py) mode=755 ;; *) mode=644 ;; esac
    install -m $mode "$msrc/$f" "$dst/macos/$f"
done
if [[ $allow -eq 0 ]]; then
    for b in "${need_bins[@]}"; do install -m 755 "$servers/$b" "$dst/bin/macos/servers/$b"; done
    # the emulator: the folder that holds shadps4, as it is (the Vulkan driver files sit beside the program)
    cp -R "$(dirname "$emubin")/." "$dst/bin/macos/"
    chmod 755 "$dst/bin/macos/shadps4"
else
    echo "placeholder: put the macOS server builds here" > "$dst/bin/macos/servers/PLACEHOLDER.txt"
    echo "placeholder: put shadps4 and its Vulkan files in bin/macos/" > "$dst/bin/macos/PLACEHOLDER.txt"
fi
# the double-clickable starter sits at the top, beside RELEASE.txt
install -m 755 "$msrc/Play-macOS.command" "$dst/Play-macOS.command"
# what this script adds must hold no tester key (the base's own test fixtures use obviously fake ones)
if grep -rIlE 'd1t_[0-9A-HJKMNP-TV-Z]{32}' "$dst/macos" "$dst/Play-macOS.command" "$msrc/MACOS-RELEASE.md" 2>/dev/null; then die "a tester key is in the macOS files"; fi
[[ -f "$msrc/MACOS-RELEASE.md" ]] && install -m 644 "$msrc/MACOS-RELEASE.md" "$dst/MACOS-RELEASE.md"
# RELEASE.txt: keep line 1, note the macOS build after it
{ head -n1 "$src/RELEASE.txt"; echo "macOS build: $(date -u +%Y-%m-%dT%H:%M:%SZ) (make-macos-release.sh)${ecommit:+, emulator commit $ecommit}"; [[ -n "$enote" ]] && echo "macOS emulator: $enote"; tail -n +2 "$src/RELEASE.txt"; } > "$dst/RELEASE.txt"
# sha256sum on Linux, shasum on a Mac: the same "<hash>  <path>" lines
if command -v sha256sum >/dev/null 2>&1; then sumcmd=(sha256sum); else sumcmd=(shasum -a 256); fi
( cd "$dst" && find . -type f ! -name SHA256SUMS.txt -print0 | sort -z | xargs -0 "${sumcmd[@]}" > SHA256SUMS.txt )
[[ -n "$out" ]] || out="$PWD/$name.zip"
case "$out" in /*) ;; *) out="$PWD/$out" ;; esac
rm -f "$out"; ( cd "$work" && zip -qr -X "$out" "$name" )
echo "wrote $out ($(du -h "$out" | cut -f1)), $(unzip -Z1 "$out" | wc -l) entries"
[[ $allow -eq 1 ]] && echo "NOTE: skeleton only (--allow-missing): no servers, no emulator. Do not publish."
exit 0
