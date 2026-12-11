#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
# SPDX-License-Identifier: GPL-2.0-or-later
# make-linux-release.sh: turn a Windows tester release into the Linux release zip.
#
#   make-linux-release.sh --base <release folder or .zip> --servers <dir> --appimage <file> [--out <zip>]
#
#   --base      the normal (Windows) release. Everything in it is kept except the Windows-only parts.
#   --servers   Linux builds of d1-activity-host, d1-oracle, d1-pkg, d1-relay, d1-responder, shadnet-server
#   --appimage  the shadPS4 AppImage built from project-tiger-shadps4 (branch d1)
#   --linux-src folder with d1-linux.sh and d1-launcher.py (default: the folder this script is in)
#   --emulator-commit the fork commit the AppImage was built from; it must be the one the base's RELEASE.txt names
#                     ("Emulator commit ...: <sha>"), and it goes into the "Linux build" line
#   --emulator-note   free text for a "Linux emulator" line (e.g. which release the AppImage came from)
#   --allow-missing   build a skeleton without servers or AppImage (for layout checks only; never publish it)
#
# Dropped from the base: Destiny.exe, bin/pwsh, bin/shadPS4, bin/servers/*.exe.
# Added: linux/ (d1-linux.sh, d1-launcher.py), bin/linux/servers/, bin/linux/shadPS4.AppImage,
#        Play-Linux.sh, LINUX-RELEASE.md. RELEASE.txt gains a "Linux build" line (line 1 stays as it was,
#        because d1-linux.sh reads the release version from it). SHA256SUMS.txt is regenerated.
# No game files, keys or credentials are ever copied: the script refuses if it finds any.
# (help: lines 4-22)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
base=""; servers=""; appimage=""; out=""; lsrc="$HERE"; allow=0; enote=""; ecommit=""
while [[ $# -gt 0 ]]; do
    case "$1" in --base|--servers|--appimage|--out|--linux-src|--emulator-note|--emulator-commit)
        [[ $# -ge 2 ]] || { echo "make-linux-release: $1 needs a value (see --help)" >&2; exit 2; } ;; esac
    case "$1" in
        --base) base="$2"; shift 2 ;; --servers) servers="$2"; shift 2 ;; --appimage) appimage="$2"; shift 2 ;;
        --out) out="$2"; shift 2 ;; --linux-src) lsrc="$2"; shift 2 ;; --allow-missing) allow=1; shift ;; --emulator-note) enote="$2"; shift 2 ;;
        --emulator-commit) ecommit="$2"; shift 2 ;;
        -h|--help) sed -n '4,22p' "$0"; exit 0 ;;
        *) echo "unknown option: $1" >&2; exit 2 ;;
    esac
done
die() { echo "make-linux-release: $*" >&2; exit 1; }
[[ -n "$base" ]] || die "--base is required"
for f in d1-linux.sh d1-launcher.py; do [[ -f "$lsrc/$f" ]] || die "missing $lsrc/$f"; done
need_bins=(d1-activity-host d1-oracle d1-pkg d1-relay d1-responder shadnet-server)
if [[ $allow -eq 0 ]]; then
    [[ -d "$servers" ]] || die "--servers <dir> is required"
    for b in "${need_bins[@]}"; do [[ -x "$servers/$b" ]] || die "missing or not executable: $servers/$b"; done
    [[ -f "$appimage" ]] || die "--appimage <file> is required"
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
# the AppImage must be of the release's own emulator commit
bcommit="$(sed -n 's/^Emulator commit ([^)]*): *\([0-9a-f]\{7,40\}\).*/\1/p' "$src/RELEASE.txt" | head -n1)"
if [[ -n "$ecommit" ]]; then
    [[ -n "$bcommit" ]] || die "the base's RELEASE.txt names no emulator commit to check --emulator-commit against"
    n=${#bcommit}; (( ${#ecommit} < n )) && n=${#ecommit}
    [[ "${ecommit:0:n}" == "${bcommit:0:n}" ]] || die "--emulator-commit $ecommit is not the release's emulator commit $bcommit"
elif [[ $allow -eq 0 ]]; then
    echo "make-linux-release: note: no --emulator-commit; the AppImage is not checked against the release's emulator commit ${bcommit:-?}" >&2
fi
name="ProjectTiger-linux-${ver}"
dst="$work/$name"
mkdir "$dst"
# copy everything except the Windows-only parts and anything that must not ship
( cd "$src" && tar -cf - --exclude=./Destiny.exe --exclude=./bin/pwsh --exclude=./bin/shadPS4 --exclude=./bin/servers \
      --exclude=./SHA256SUMS.txt --exclude='*.pkg' --exclude=eboot.bin --exclude='*.key' --exclude='tester-key*' . ) | ( cd "$dst" && tar -xf - )
# refuse to ship anything that looks like game data or a credential
bad=$(find "$dst" \( -name 'eboot.bin' -o -name 'sku_config.txt' -o -name '*.pkg' -o -name 'tester-key*' -o -name 'install-id*' \) | head -5)
[[ -z "$bad" ]] || die "refusing to ship: $bad"
mkdir -p "$dst/linux" "$dst/bin/linux/servers"
install -m 755 "$lsrc/d1-linux.sh" "$dst/linux/d1-linux.sh"
install -m 644 "$lsrc/d1-launcher.py" "$dst/linux/d1-launcher.py"
if [[ $allow -eq 0 ]]; then
    find "$dst/bin/linux" -name 'PLACEHOLDER.txt' -delete
    for b in "${need_bins[@]}"; do install -m 755 "$servers/$b" "$dst/bin/linux/servers/$b"; done
    install -m 755 "$appimage" "$dst/bin/linux/shadPS4.AppImage"
else
    echo "placeholder: put the Linux server builds here" > "$dst/bin/linux/servers/PLACEHOLDER.txt"
    echo "placeholder: put shadPS4.AppImage in bin/linux/" > "$dst/bin/linux/PLACEHOLDER.txt"
fi
cat > "$dst/Play-Linux.sh" <<'PLAY'
#!/usr/bin/env bash
# Starts the Project Tiger launcher on Linux. Needs python3 and PyQt6 (the launcher says what is missing).
cd "$(dirname "$0")" || exit 1
exec python3 linux/d1-launcher.py "$@"
PLAY
chmod 755 "$dst/Play-Linux.sh"
# what this script adds must hold no tester key (the base's own test fixtures use obviously fake ones)
if grep -rIlE 'd1t_[0-9A-HJKMNP-TV-Z]{32}' "$dst/linux" "$dst/Play-Linux.sh" "$lsrc/LINUX-RELEASE.md" 2>/dev/null; then die "a tester key is in the Linux files"; fi
[[ -f "$lsrc/LINUX-RELEASE.md" ]] && install -m 644 "$lsrc/LINUX-RELEASE.md" "$dst/LINUX-RELEASE.md"
# RELEASE.txt: keep line 1, note the Linux build after it
{ head -n1 "$src/RELEASE.txt"; echo "Linux build: $(date -u +%Y-%m-%dT%H:%M:%SZ) (make-linux-release.sh)${ecommit:+, emulator commit $ecommit}"; [[ -n "$enote" ]] && echo "Linux emulator: $enote"; tail -n +2 "$src/RELEASE.txt"; } > "$dst/RELEASE.txt"
( cd "$dst" && find . -type f ! -name SHA256SUMS.txt -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS.txt )
[[ -n "$out" ]] || out="$PWD/$name.zip"
case "$out" in /*) ;; *) out="$PWD/$out" ;; esac
rm -f "$out"; ( cd "$work" && zip -qr -X "$out" "$name" )
echo "wrote $out ($(du -h "$out" | cut -f1)), $(unzip -Z1 "$out" | wc -l) entries"
[[ $allow -eq 1 ]] && echo "NOTE: skeleton only (--allow-missing): no servers, no emulator. Do not publish."
exit 0
