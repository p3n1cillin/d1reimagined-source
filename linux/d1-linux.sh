#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
# d1-linux.sh - Project Tiger on Linux: the Linux stand-in for the Windows tester flow
# (d1-tester-setup.ps1 -MakeManifest, d1-lab-net.cmd, Start-D1ContainedBoot.ps1), with the native Linux build of the
# project's shadPS4 fork. Two ways to play:
#   This PC   the servers run on this machine (run)
#   hosted    the game plays on our servers through d1-relay and your tester key (hosted)
#
#   d1-linux.sh prepare [hosted]  plain ELF + served manifest from your dump (once); "prepare hosted" writes only the client patch
#   d1-linux.sh net-up [ports]    the lab network, needed by run (and hosted on an emulator without a contained network): lo alias 10.77.0.2 + hosts redirects +
#                                 ports below 1024 for ordinary programs (sudo). "net-up ports" does only the ports part.
#   d1-linux.sh net-down          undo net-up (sudo)
#   d1-linux.sh config            emulator config.json + users.json: local shadNet on (backs both up first)
#   d1-linux.sh run [orbit|mission1|PROFILE]  servers + activity host + emulator on This PC, as the launcher's Orbit (default)
#                                 or Mission 1 (A Guardian Rises) tile; Ctrl-C or closing the game stops all
#   d1-linux.sh hosted [orbit|mission1 [ACTIVITY]|tower]  the same on our servers: d1-relay + emulator, no local servers
#   d1-linux.sh perfcheck         while the game runs (second terminal): where the time goes (needs perf)
#   d1-linux.sh status            what is set up and what is listening
#   d1-linux.sh items-env         KEY=VALUE lines for tools/item_manager/item_manager.py (the launcher's Items button): D1_STAGING (this
#                                 script's runs folder, where it finds the newest This PC run), D1_ORACLE, D1_EBOOT, D1_GAME
#
# Per-run knobs (environment or linux.env):
#   D1_LINUX_EMU_ENV="K=V K=V"  extra emulator knobs after the profile's, e.g. "D1_FPS=30 D1_DRAW_STATS=1"
#   D1_LINUX_NET=auto|contained|lab  which network the emulator uses. auto: run uses the lab network that net-up makes (the
#                               contained network for This PC is untested: opt in with contained); hosted uses the emulator's
#                               own contained network when its binary has one, else the lab network
#
# Settings come from the environment or ${XDG_CONFIG_HOME:-~/.config}/d1reimagined/linux.env (KEY=VALUE lines):
#   D1_GAME        the base dump folder (holds eboot.bin, sce_sys, packages)
#   D1_UPDATE      the update folder (default: $D1_GAME-UPDATE)
#   D1_SRC         the project-tiger-source checkout (or the release folder that holds tools/ and ps4/)
#   D1_EMU         the folder holding the built shadps4 (the build folder)
#   D1_DATA        where generated files and run folders go (default ${XDG_DATA_HOME:-~/.local/share}/D1Reimagined)
#   D1_SERVER_BIN  the folder of the server programs (default $D1_SRC/ps4/d1-server/target/release)
#   D1_EMU_BIN     the emulator program when it is not $D1_EMU/shadps4: a path to a program or to a .AppImage (unpacked once
#                  into $D1_DATA/appimage/ and started from there, so stopping it stops the game)
#   D1_USE_OWN=1   inside the Linux release zip (a bin/linux/ folder next to this one's folder) the servers and the emulator of the
#                  zip are used; this keeps your own D1_SRC, D1_EMU, D1_SERVER_BIN and D1_EMU_BIN instead
#   D1_WIDTH / D1_HEIGHT   render size for config (e.g. 2560 / 1440; blank = 1920x1080)
#   D1_FPS, D1_FULLSCREEN, D1_OVERLAY, D1_FPS_FAST_GUARD, D1_FPS_FLOOR, D1_MOUSE_*, D1_KBM_PROMPTS, D1_PC_LAYOUT, D1_PAD_KEEP_KEYBOARD, D1_TELEPORT
#                  passed on to the emulator when set (the launcher's Settings; D1_LINUX_EMU_ENV does the same by hand)
#   D1_PLAYER_NAME the Guardian name a run signs in as (3 to 16 letters, digits, _ or -; default D1Guardian): users.json user 1000's
#                  shadnet_npid is set to it at every start. The launcher passes the account's name for a hosted run
#   D1_FPS60=1     the 60 Hz engine clock client patch (ps4/patches/CUSA00219-56578-lab-orbit-60hz.xml) instead of the stock 30 Hz one: the
#                  launcher's "Frame rate above 30 (experimental)". Off by default: above 30 the first mission's Breach -> Divide
#                  transition has a confirmed crash (project issue 662)
#
# Hosted play also needs, in ${XDG_CONFIG_HOME:-~/.config}/d1reimagined/:
#   tester-key     your tester key, one line (mode 600; /tester-key in our Discord). It is only ever handed to d1-relay as a file.
#   launcher.env   a line D1_RELAY_URL=... (also looked for in $D1_SRC and the folder above this script), or set
#                  D1_LAUNCHER_RELAY_URL for one run. Without either, the address is asked of the project's API with the key,
#                  as the Windows launcher does (GET https://d1reimagined.com/api/tester/relay). The address
#                  is never printed, logged or put in a file by this script; only d1-relay's own command line carries it.
#
# Containment: nothing here talks to any service except our servers in hosted mode (through d1-relay). With the emulator's
# contained network the guest sees 10.77.0.2, the host side is 127.77.0.2, only the names in tools/ps4_setup/d1-hosts.txt resolve
# and every other destination is refused inside the emulator. Without it, the lab address and hosts redirects of net-up do the
# same job at the system's level.
set +x   # the relay address must never reach a trace: no xtrace, inherited or asked for
unset SHELLOPTS BASHOPTS BASH_XTRACEFD _d1_relay_url _d1_relay_args 2>/dev/null || true
set -euo pipefail

LAB_IP=10.77.0.2            # the guest's own address (what the game sees)
CONTAINED_HOST=127.77.0.2   # the contained network's host side
LOW_PORT_OFFSET=20000       # guest ports 80 and 443 become 20080 and 20443 on the host (no root needed)
BEGIN='# >>> D1 local redirects (d1-linux.sh)'
END='# <<< D1 local redirects'
CONF_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/d1reimagined"
CONF="$CONF_DIR/linux.env"
[[ -f "$CONF" ]] && set -a && . "$CONF" && set +a
# The Linux release zip: this file is <root>/linux/d1-linux.sh and <root>/bin/linux/ holds the servers and the emulator (an AppImage).
# They are used unless D1_USE_OWN=1 (a developer testing their own build).
_here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -f "$_here/../RELEASE.txt" && -d "$_here/../bin/linux" && "${D1_USE_OWN:-}" != 1 ]]; then
    D1_SRC="$_here/.."; D1_EMU="$_here/../bin/linux"; D1_SERVER_BIN="$_here/../bin/linux/servers"; D1_EMU_BIN=""
    [[ -f "$D1_EMU/shadPS4.AppImage" ]] && D1_EMU_BIN="$D1_EMU/shadPS4.AppImage"
fi
unset _here
D1_DATA="${D1_DATA:-${XDG_DATA_HOME:-$HOME/.local/share}/D1Reimagined}"
D1_UPDATE="${D1_UPDATE:-${D1_GAME:-}-UPDATE}"
# Absolute, symlink-free paths: the emulator is started after a cd, so a relative one would point somewhere else.
for _v in D1_GAME D1_UPDATE D1_SRC D1_EMU D1_EMU_BIN D1_SERVER_BIN D1_DATA; do
    [[ -n "${!_v:-}" && "${!_v}" != "-UPDATE" ]] && printf -v "$_v" '%s' "$(realpath -m -- "${!_v}")"
done
unset _v
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MACOS="$HERE/../macos"      # the Python helpers and mission1.env are shared with the macOS runner, by path
ELF="$D1_DATA/eboot-56578.elf"
MANIFEST="$D1_DATA/manifest-56578.bin"
PATCH="$D1_DATA/d1-lab-orbit-0133.xml"
PORT_START_PREV="$D1_DATA/port-start.prev"
PORT_START_FILE=/proc/sys/net/ipv4/ip_unprivileged_port_start
out=""
pids=()
# sha256 of the manifest the CUSA00219 (US) 01.33 packages give; another region's packages differ (same pin as macos/d1-mac.sh).
MANIFEST_PIN=50f2b13866773d7143f65218c3205179147406ac3d32d50c536028d9de515bb0

# Where the emulator keeps user/ (config.json, users.json, log/): the portable "user" folder in its working directory
# (the folder of the binary, where this script starts it) when that exists, else $XDG_DATA_HOME/shadPS4 (src/common/path_util.cpp).
emu_user() {
    if [[ -n "${D1_EMU:-}" && -d "$D1_EMU/user" ]]; then echo "$D1_EMU/user"
    else echo "${XDG_DATA_HOME:-$HOME/.local/share}/shadPS4"; fi
}
EMU_USER="$(emu_user)"

# sudo through an askpass helper when one is given (the launcher sets SUDO_ASKPASS), plain sudo in a terminal.
sudo() { if [[ -n "${SUDO_ASKPASS:-}" ]]; then command sudo -A "$@"; else command sudo "$@"; fi; }

say() { printf '%s\n' "$*"; }
die() { printf 'd1-linux: %s\n' "$*" >&2; exit 1; }
need() { [[ -n "${!1:-}" ]] || die "set $1 (environment or $CONF)"; }
bin_dir() { echo "${D1_SERVER_BIN:-$D1_SRC/ps4/d1-server/target/release}"; }
has_cmd() { command -v "$1" >/dev/null 2>&1; }

# A port is up when a TCP connect to it succeeds (nc -z -w 2; bash's /dev/tcp when nc is not installed).
port_up() {
    if has_cmd nc; then nc -z -w 2 "$1" "$2" >/dev/null 2>&1
    else timeout 2 bash -c ">/dev/tcp/$1/$2" >/dev/null 2>&1; fi
}
has_lab() { has_cmd ip && [[ "$(ip -4 addr show dev lo 2>/dev/null)" == *"inet $LAB_IP/"* ]]; }
has_hosts() { [[ -r /etc/hosts && "$(cat /etc/hosts)" == *"$BEGIN"* ]]; }
port_start() { cat "$PORT_START_FILE" 2>/dev/null || echo 1024; }
low_ports_ok() { (( $(port_start) <= 80 )); }
# The emulator program to start (EMU_EXE) and the file to read for its features (EMU_GREP). An AppImage is compressed, so it is
# unpacked once into $D1_DATA/appimage/<size-mtime>/; its AppRun execs the emulator, so the process we hold is the game itself.
EMU_EXE="${D1_EMU:-}/shadps4"; EMU_GREP="$EMU_EXE"
resolve_emu() {
    local b="${D1_EMU_BIN:-}" dir tmp
    if [[ -z "$b" ]]; then EMU_EXE="${D1_EMU:-}/shadps4"; EMU_GREP="$EMU_EXE"; return 0; fi
    if [[ "$b" != *.AppImage ]]; then EMU_EXE="$b"; EMU_GREP="$b"; return 0; fi
    [[ -f "$b" ]] || die "no emulator at $b"
    dir="$D1_DATA/appimage/$(stat -c '%s-%Y' "$b")"
    if [[ ! -x "$dir/AppRun" ]]; then
        say "unpacking the emulator (once)..."
        mkdir -p "$D1_DATA/appimage"; tmp="$(mktemp -d "$D1_DATA/appimage/.unpack.XXXXXX")"
        if ( cd "$tmp" && "$b" --appimage-extract >/dev/null 2>&1 ) && [[ -x "$tmp/squashfs-root/AppRun" ]]; then
            rm -rf "$dir"; mv "$tmp/squashfs-root" "$dir"; rm -rf "$tmp"
        else
            rm -rf "$tmp"; die "could not unpack $b (is it executable? chmod +x)"
        fi
    fi
    EMU_EXE="$dir/AppRun"; EMU_GREP="$dir/usr/bin/shadps4"
}
emu_has() { [[ -f "$EMU_GREP" ]] && grep -aq -- "$1" "$EMU_GREP"; }

# Which network the emulator runs on: contained (its own, no root) or lab (alias + hosts redirects, net-up).
NET=lab; OFFSET=0; HOST_IP="$LAB_IP"
choose_net() { # $1 = local (This PC: auto means lab) or hosted (auto means contained when the emulator has it)
    local want="${D1_LINUX_NET:-auto}" kind="${1:-local}"
    [[ "$want" != auto || "$kind" != local ]] || want=lab
    case "$want" in auto|contained|lab) ;; *) say "d1-linux: D1_LINUX_NET must be auto, contained or lab" >&2; return 1 ;; esac
    if [[ "$want" != lab ]] && emu_has D1_NET_CONTAINED; then
        NET=contained; HOST_IP="$CONTAINED_HOST"
        if emu_has D1_NET_LOW_PORT_OFFSET; then OFFSET="$LOW_PORT_OFFSET"; fi
    elif [[ "$want" == contained ]]; then
        say "d1-linux: this emulator has no contained network (D1_NET_CONTAINED is not in it): build the d1 branch, or unset D1_LINUX_NET" >&2
        return 1
    fi
}
# Guest ports 80 and 443 as the servers listen on the host.
p80() { echo $((80 + OFFSET)); }
p443() { echo $((443 + OFFSET)); }

check_net() { # the system-level pieces the chosen network needs
    if [[ "$NET" == lab ]]; then
        has_lab || die "$LAB_IP is not on lo: run d1-linux.sh net-up"
        has_hosts || die "hosts redirects missing: run d1-linux.sh net-up"
    fi
    if (( OFFSET == 0 )) && ! low_ports_ok; then
        die "ports 80 and 443 need $PORT_START_FILE at 80 or lower (it is $(port_start)): run d1-linux.sh net-up ports"
    fi
}

cmd_prepare() {
    need D1_GAME; need D1_SRC
    mkdir -p "$D1_DATA"
    # The lab client patch with AppVer matched to a base+update dump (APP_VER 01.33).
    sed 's/AppVer="01.00"/AppVer="01.33"/g' "$D1_SRC/ps4/patches/CUSA00219-56578-lab-orbit.xml" > "$PATCH"
    say "ok: client patch $PATCH ($(grep -c 'AppVer="01.33"' "$PATCH") sections)"
    if [[ "${1:-}" == hosted ]]; then say "hosted only: no ELF or manifest needed (our servers have their own)"; return 0; fi
    [[ -d "$D1_UPDATE" ]] || die "no update folder at $D1_UPDATE (set D1_UPDATE)"
    local pkg; pkg="$(bin_dir)/d1-pkg"
    [[ -x "$pkg" ]] || die "build the servers first: cd $D1_SRC/ps4/d1-server && cargo build --release"
    # The 01.33 executable is the update's; fall back to the base's for a merged dump.
    local eboot="$D1_UPDATE/eboot.bin"; [[ -f "$eboot" ]] || eboot="$D1_GAME/eboot.bin"
    python3 -I "$MACOS/d1-self-to-elf.py" "$eboot" "$ELF"
    say "building the served manifest (can take a while)..."
    "$pkg" --dir "$D1_GAME/packages" --dir "$D1_UPDATE/packages" manifest --allow-overflow -o "$MANIFEST.tmp"
    mv "$MANIFEST.tmp" "$MANIFEST"
    local sha; sha="$(sha256sum "$MANIFEST" | cut -d' ' -f1)"
    if [[ "$sha" == "$MANIFEST_PIN" ]]; then say "ok: manifest matches the pinned 56578 manifest"
    else say "NOTE: manifest sha256 $sha differs from the CUSA00219 pin (expected for another region's packages; tell the developer)"; fi
}

hosts_names() { awk '/^[[:space:]]*127\.0\.0\.1[[:space:]]/ {print $2}' "$D1_SRC/tools/ps4_setup/d1-hosts.txt" | awk '!seen[$0]++'; }

write_hosts() { # $1 = target address, or empty to remove the block
    local tmp
    # A start marker with no end marker (hand-edited): removing "up to the end" would cut the rest of the file. Refuse.
    if grep -qxF "$BEGIN" /etc/hosts && ! grep -qxF "$END" /etc/hosts; then
        die "/etc/hosts has the '$BEGIN' line but no '$END' line; not changed. Fix it by hand (backups: /etc/hosts.d1-backup-*)"
    fi
    tmp="$(mktemp)"
    awk -v b="$BEGIN" -v e="$END" '$0==b{s=1;next} $0==e{s=0;next} !s' /etc/hosts > "$tmp"
    if [[ -n "$1" ]]; then
        { echo "$BEGIN"; hosts_names | while read -r n; do printf '%-11s %s\n' "$1" "$n"; done; echo "$END"; } >> "$tmp"
    fi
    sudo cp /etc/hosts "/etc/hosts.d1-backup-$(date +%Y%m%d-%H%M%S)"
    # keep the three newest backups
    ls -1t /etc/hosts.d1-backup-* 2>/dev/null | tail -n +4 | while read -r old; do sudo rm -f -- "$old"; done
    sudo cp "$tmp" /etc/hosts; rm -f "$tmp"   # cp keeps the file's own owner, mode and SELinux label
    if has_cmd resolvectl; then sudo resolvectl flush-caches 2>/dev/null || true; fi
}

# Ports 80 and 443 for ordinary programs: one sysctl, kept until reboot or net-down. The previous value is saved to put back.
ports_up() {
    mkdir -p "$D1_DATA"
    if ! low_ports_ok; then
        [[ -s "$PORT_START_PREV" ]] || port_start > "$PORT_START_PREV"
        sudo sysctl -w net.ipv4.ip_unprivileged_port_start=80 >/dev/null
    fi
}
ports_down() {
    if [[ -s "$PORT_START_PREV" ]]; then
        sudo sysctl -w "net.ipv4.ip_unprivileged_port_start=$(cat "$PORT_START_PREV")" >/dev/null && rm -f "$PORT_START_PREV"
    fi
}

cmd_net_up() {
    if [[ "${1:-}" == ports ]]; then ports_up; say "ok: ports below 1024 are open to ordinary programs (now $(port_start); undo: d1-linux.sh net-down)"; return 0; fi
    need D1_SRC; has_cmd ip || die "the ip command (iproute2) is needed"
    has_lab || sudo ip addr add "$LAB_IP/32" dev lo
    write_hosts "$LAB_IP"
    ports_up
    say "ok: $LAB_IP on lo, $(hosts_names | wc -l | tr -d ' ') names -> $LAB_IP, ports below 1024 open (undo: d1-linux.sh net-down)"
}

cmd_net_down() {
    if has_lab; then sudo ip addr del "$LAB_IP/32" dev lo; fi
    if has_hosts; then write_hosts ""; fi
    ports_down
    say "ok: lab address, redirects and the port setting removed"
}

cmd_config() {
    need D1_SRC
    # A current shadPS4 is CLI-only and writes no config until it plays a game: start from an empty one (the emulator fills in
    # its own defaults for every key that is missing).
    mkdir -p "$EMU_USER"
    [[ -f "$EMU_USER/config.json" ]] || { echo '{}' > "$EMU_USER/config.json"; say "created an empty $EMU_USER/config.json"; }
    local stamp; stamp="$(date +%Y%m%d-%H%M%S)"
    cp "$EMU_USER/config.json" "$EMU_USER/config.json.d1-backup-$stamp"
    [[ -f "$EMU_USER/users.json" ]] && cp "$EMU_USER/users.json" "$EMU_USER/users.json.d1-backup-$stamp"
    local npid=D1Guardian   # the Guardian's name, as the launcher passes it: 3 to 16 letters, digits, _ or -
    [[ "${D1_PLAYER_NAME:-}" =~ ^[A-Za-z0-9_-]{3,16}$ ]] && npid="$D1_PLAYER_NAME"
    D1_WIDTH="${D1_WIDTH:-}" D1_HEIGHT="${D1_HEIGHT:-}" python3 -I - "$EMU_USER" "$D1_SRC/tools/ps4_setup/shadps4-config.d1.json" "$npid" <<'PY'
import json, os, sys, pathlib
user, tmpl, npid = pathlib.Path(sys.argv[1]), json.load(open(sys.argv[2])), sys.argv[3]
cfg_p = user / "config.json"; cfg = json.loads(cfg_p.read_text())
for sec, kv in tmpl.items():
    cfg.setdefault(sec, {}).update(kv)
w, h = os.environ.get("D1_WIDTH", ""), os.environ.get("D1_HEIGHT", "")
if w.isdigit() and h.isdigit() and (int(w), int(h)) != (1920, 1080):
    cfg["D1Video"] = {"width": int(w), "height": int(h)}   # the render-size route (start_emulator sets D1_VIDEO=1 for it)
    print(f"ok: render size {w}x{h} (D1Video in config.json)")
else:
    cfg.pop("D1Video", None)
gen = cfg.get("General", {})
for k in tmpl.get("Network", {}):   # the network keys live in Network only
    gen.pop(k, None)
cfg_p.write_text(json.dumps(cfg, indent=4) + "\n")
users_p = user / "users.json"
if users_p.exists():
    u = json.loads(users_p.read_text())
    for e in u.get("Users", {}).get("user", []):
        if e.get("user_id") == 1000:
            # "d1-local" is a fixed local-only placeholder for the loopback shadNet, not a secret
            e.update(shadnet_enabled=True, shadnet_npid=npid, shadnet_password="d1-local")
    users_p.write_text(json.dumps(u, indent=4) + "\n")
    print("ok: users.json user 1000 signs in to the local shadNet")
else:
    print("NOTE: no users.json yet; start the emulator once, then run config again")
print("ok: config.json network keys set (local shadNet 127.0.0.1:31313, UPnP off)")
for home in range(1000, 1004):   # skips the first-run Save Migration question
    for sub in ("savedata", "trophy", "inputs"):
        (user / "home" / str(home) / sub).mkdir(parents=True, exist_ok=True)
PY
    say "backups: $EMU_USER/*.d1-backup-$stamp"
}

# Stop what this script started, by exact PID only.
cleanup() {
    trap - EXIT INT TERM HUP
    local p
    [[ "$(head -n 1 "$PIDFILE" 2>/dev/null)" != "$$" ]] || rm -f "$PIDFILE"   # only this run's own file
    say "stopping: ${pids[*]:-}"
    for p in "${pids[@]:-}"; do [[ -n "$p" ]] && kill "$p" 2>/dev/null || true; done
    sleep 1
    for p in "${pids[@]:-}"; do [[ -n "$p" ]] && kill -9 "$p" 2>/dev/null || true; done
    [[ -z "$out" ]] || say "run folder: $out"
}
# A signal ends the script (the EXIT trap then runs cleanup once); without the exit, a Ctrl-C would stop the cleanup's
# victims and then carry on with the start.
install_traps() {
    trap cleanup EXIT
    trap 'exit 130' INT
    trap 'exit 143' TERM
    trap 'exit 129' HUP
}

# The pid file of this run: line 1 is this script's pid, then the pids it started. It lets a later run tell a leftover
# (the script is gone) from a live run, and stop only those pids.
PIDFILE="$D1_DATA/servers.pid"
write_pidfile() { mkdir -p "$D1_DATA"; { echo "$$"; printf '%s\n' "${pids[@]:-}"; } > "$PIDFILE"; }
# True when $1 is alive and its command line mentions $2 (a recycled pid is not ours).
pid_is() { [[ -r "/proc/$1/cmdline" ]] && [[ "$(tr '\0' ' ' < "/proc/$1/cmdline" 2>/dev/null)" == *"$2"* ]]; }
stop_leftovers() { # $1 = the servers' folder
    [[ -s "$PIDFILE" ]] || return 0
    local owner p list=()
    owner="$(head -n 1 "$PIDFILE")"
    if [[ "$owner" =~ ^[0-9]+$ ]] && pid_is "$owner" "d1-linux.sh"; then
        die "another d1-linux.sh run is going (pid $owner): close its game window or press Ctrl-C there first"
    fi
    while IFS= read -r p; do
        [[ "$p" =~ ^[0-9]+$ && "$p" != "$owner" ]] && pid_is "$p" "$1/" && list+=("$p")
    done < <(tail -n +2 "$PIDFILE")
    if (( ${#list[@]} )); then
        say "stopping leftovers of an earlier run (pids ${list[*]})"
        kill "${list[@]}" 2>/dev/null || true
        sleep 2
    fi
    rm -f "$PIDFILE"
}

# The Guardian name this run signs in as: D1_PLAYER_NAME when it is 3 to 16 letters, digits, _ or -, else D1Guardian (what D1Paths.ps1
# -Npid does on Windows). It goes into the emulator's users.json (user 1000) at every start; the name is never printed.
set_npid() {
    local npid=D1Guardian
    [[ "${D1_PLAYER_NAME:-}" =~ ^[A-Za-z0-9_-]{3,16}$ ]] && npid="$D1_PLAYER_NAME"
    [[ -f "$EMU_USER/users.json" ]] || return 0
    python3 -I - "$EMU_USER/users.json" "$npid" <<'PY' || say "note: the Guardian name could not be set in users.json"
import json, pathlib, sys
p, npid = pathlib.Path(sys.argv[1]), sys.argv[2]
u = json.loads(p.read_text()); changed = False
for e in u.get("Users", {}).get("user", []):
    if e.get("user_id") == 1000 and e.get("shadnet_npid") != npid:
        e["shadnet_npid"] = npid; changed = True
if changed: p.write_text(json.dumps(u, indent=4) + "\n")
PY
}

# The client patch to start with: $PATCH, or with D1_FPS60=1 the 60 Hz one made the same way (AppVer matched to the base+update dump).
client_patch() {
    if [[ "${D1_FPS60:-}" == 1 ]]; then
        local src="$D1_SRC/ps4/patches/CUSA00219-56578-lab-orbit-60hz.xml" dst="$D1_DATA/d1-lab-orbit-60hz-0133.xml"
        if [[ -f "$src" ]] && sed 's/AppVer="01.00"/AppVer="01.33"/g' "$src" > "$dst"; then echo "$dst"; return 0; fi
        echo "no 60 Hz client patch in this release: playing at the stock 30 Hz clock" >&2
    fi
    echo "$PATCH"
}

# Starts the emulator (background; its pid is $EMU_PID) with the profile's knobs. $1 = run folder, $2 = a file of KEY=VALUE lines.
start_emulator() {
    local run="$1" envfile="$2" patch
    patch="$(client_patch)"
    set_npid
    touch "$run/emu-started"
    ( cd "$D1_EMU"
      local kv k v
      while IFS= read -r kv; do
          [[ -n "$kv" ]] || continue; k="${kv%%=*}"; v="${kv#*=}"
          if [[ -z "$v" ]]; then unset "$k"; else export "$k=$v"; fi
      done < "$envfile"
      # The launcher's Settings, as plain variables in linux.env (an empty one is skipped)
      local n
      for n in D1_FPS D1_FULLSCREEN D1_OVERLAY D1_FPS_FAST_GUARD D1_FPS_FLOOR D1_MOUSE_LOOK_SENS D1_MOUSE_ADS_SENS \
               D1_MOUSE_INVERT_Y D1_KBM_PROMPTS D1_PC_LAYOUT D1_MOUSE_LOOK D1_MOUSE_BUTTONS D1_MOUSE_CURSOR D1_PAD_KEEP_KEYBOARD D1_TELEPORT; do
          [[ -n "${!n:-}" ]] && export "$n=${!n}"
      done
      if [[ "${D1_WIDTH:-}" =~ ^[0-9]+$ && "${D1_HEIGHT:-}" =~ ^[0-9]+$ ]] && ! [[ "$D1_WIDTH" == 1920 && "$D1_HEIGHT" == 1080 ]]; then
          export D1_VIDEO=1
      fi
      # The test teleport is a button in the in-game F10 panel (the D1 Video controls): the Windows launcher always switches that panel on.
      [[ "${D1_TELEPORT:-}" == 1 ]] && export D1_VIDEO=1
      for kv in ${D1_LINUX_EMU_ENV:-}; do [[ "$kv" == *=* ]] && export "$kv"; done
      export D1_GUEST_IP="$LAB_IP"
      if [[ "$NET" == contained ]]; then
          # The emulator reads D1_NET_HOSTS as a plain path; it fails closed (refuses everything) on a bad value.
          export D1_NET_CONTAINED="$CONTAINED_HOST" D1_NET_HOSTS="$D1_SRC/tools/ps4_setup/d1-hosts.txt"
          if (( OFFSET > 0 )); then export D1_NET_LOW_PORT_OFFSET="$OFFSET"; else unset D1_NET_LOW_PORT_OFFSET; fi
      else
          unset D1_NET_CONTAINED D1_NET_HOSTS D1_NET_LOW_PORT_OFFSET
      fi
      env | grep -E '^(D1_|VK_|SDL_)' | grep -v '^D1_PLAYER_NAME=' | sort > "$run/emulator-environment.txt"
      exec "$EMU_EXE" --show-fps -p "$patch" -g "$D1_GAME/eboot.bin" ) \
        >"$run/emulator.log" 2>&1 &
    EMU_PID=$!
    pids+=("$EMU_PID")
}

# The emulator must say it has the contained network, or it is stopped (its own refusals would otherwise go unseen).
confirm_contained() { # $1 = run folder; waits up to 120 s
    # The host address must end there: 127.77.0.2 is not 127.77.0.20.
    local run="$1" t=0 log="$EMU_USER/log/shad_log.txt"
    local want="D1 contained network: ${LAB_IP//./\\.} -> ${CONTAINED_HOST//./\\.}([^0-9]|\$)"
    while (( t < 120 )); do
        if grep -qE "$want" "$run/emulator.log" 2>/dev/null ||
           { [[ "$log" -nt "$run/emu-started" ]] && grep -qE "$want" "$log" 2>/dev/null; }; then
            say "ok: the emulator confirms its contained network ($LAB_IP -> $CONTAINED_HOST)"; return 0
        fi
        kill -0 "$EMU_PID" 2>/dev/null || die "the emulator exited before it confirmed its contained network; see $run/emulator.log"
        sleep 1; t=$((t + 1))
    done
    kill "$EMU_PID" 2>/dev/null || true
    die "the emulator did not confirm its contained network in 120 s and was stopped; see $run/emulator.log"
}

# Progress as the game logs it, polled (no tail -F, so no orphan to clean up).
watch_progress() { # $1 = emulator log
    ( local n=0 m
      while kill -0 "$EMU_PID" 2>/dev/null; do
          m="$(wc -l < "$1" 2>/dev/null || echo 0)"
          if (( m > n )); then tail -n +$((n + 1)) "$1" | grep -oE "(Entering state '[^']*'|for reason 'error\.[a-z_]+')" || true; n="$m"; fi
          sleep 2
      done ) &
    pids+=($!)
}

diagnose() { # $1 = run folder
    say "--- diagnostics (also saved to $1/diagnostics.txt)"
    { set +e +o pipefail
        echo "# processes (STAT: R/S running, T stopped)"
        ps -o pid,stat,etime,args -p "$(IFS=,; echo "${pids[*]}")" 2>&1 | cut -c1-160
        echo "# sockets listening on 80 / 443 / 8080 / 31313 and the contained ports"
        has_cmd ss && ss -ltn 2>/dev/null | grep -E "[.:](80|443|8080|8443|20080|20443|31313)[[:space:]]" | cut -c1-120
        echo "# net: $NET, host $HOST_IP, offset $OFFSET; unprivileged port start $(port_start); open files limit $(ulimit -n)"
        echo "# connects"
        local x
        for x in "$HOST_IP $(p80)" "$HOST_IP $(p443)" "$HOST_IP 4110" "127.0.0.1 31313" "127.0.0.1 31315"; do
            # shellcheck disable=SC2086 # the pair is two words
            port_up $x && echo "up:   $x" || echo "DOWN: $x"
        done
        echo "curl http://$HOST_IP:$(p80)/ : $(curl -s -o /dev/null -w '%{http_code}' --max-time 4 "http://$HOST_IP:$(p80)/" 2>&1; echo " exit=$?")"
    } 2>&1 | tee "$1/diagnostics.txt" || true
}

cmd_run() {
    need D1_GAME; need D1_SRC; need D1_EMU
    local bin; bin="$(bin_dir)"
    resolve_emu
    for f in "$ELF" "$MANIFEST" "$PATCH"; do [[ -f "$f" ]] || die "missing $f: run d1-linux.sh prepare"; done
    for s in shadnet-server d1-responder d1-activity-host; do [[ -x "$bin/$s" ]] || die "missing $bin/$s: cd $D1_SRC/ps4/d1-server && cargo build --release"; done
    [[ -x "$EMU_EXE" ]] || die "no emulator at $EMU_EXE: build the emulator (linux/README.md)"
    has_cmd openssl || die "openssl is needed (a short-lived certificate for the sign-on names)"
    choose_net local || exit 1
    [[ "$NET" != contained ]] || say "NOTE: This PC on the emulator's contained network is untested (D1_LINUX_NET=contained); the lab network is the tried route."
    check_net
    # Leftovers of an earlier run that ended without its cleanup (terminal closed): only the pids that run wrote down.
    stop_leftovers "$bin"
    local busy="" a p
    for a in "$HOST_IP" 127.0.0.1; do for p in "$(p80)" "$(p443)" 8080 8788 3075 4110 31313 31315 32556; do
        port_up "$a" "$p" && busy="$busy $a:$p"
    done; done
    [[ -z "$busy" ]] || die "server ports already in use:$busy (another program holds them; nothing was stopped: close it, or the other run, and start again)"

    out="$D1_DATA/runs/$(date -u +%Y%m%d-%H%M%S)"; mkdir -p "$out/uploads" "$out/character-transcripts"
    # A short-lived lab certificate for the sign-on names (the client does not pin it).
    cat > "$out/cert.cnf" <<EOF
[req]
distinguished_name=dn
x509_extensions=ext
prompt=no
[dn]
CN=signon.deadorbit.net
[ext]
subjectAltName=DNS:signon.deadorbit.net,DNS:signon.gravityshavings.net,DNS:www1.signon.deadorbit.net,DNS:www1.signon.gravityshavings.net
EOF
    openssl req -x509 -newkey rsa:2048 -nodes -days 2 -config "$out/cert.cnf" \
        -keyout "$out/tls.key" -out "$out/tls.crt" >/dev/null 2>&1 || die "certificate generation failed"

    # The canonical responder knobs (Start-D1ContainedBoot.ps1, tester mode, -LabIp). The addresses are the guest's view.
    export D1_REPO="$D1_SRC" D1_BUILDS="$D1_SRC/ps4/capture-rig/builds.json" D1_BUILD=later-56578
    export D1_ACCOUNT_SOID=0xD100000000000001 D1_CHARACTER_SOID=0xD100000000000101 D1_503_SOID=1
    export D1_CHARACTER_LIFECYCLE=1 D1_PUSH_CHARACTER=1 D1_PUSH_FAMILY=4,3 D1_PUSH_AT=echo D1_ACTIVITY_HOST=0
    export D1_IP="$LAB_IP" D1_BAP_IP="$LAB_IP" D1_CLIENT_IP="$LAB_IP" D1_MANIFEST_FILE="$MANIFEST" D1_EBOOT="$ELF"
    export D1_UPLOAD_DIR="$out/uploads" D1_CHARACTER_TRANSCRIPT_DIR="$out/character-transcripts"
    unset D1_PROFILE_FILE
    export D1_RESPONDER_LOG_TIME=1   # timestamps in the responder logs

    # The launch profile (d1-full-game.ps1's format), as Destiny.exe's Orbit session serves it, plus the
    # activity host's own knobs (Start-D1ContainedBoot.ps1 -ActivityHost). The profile's lines win.
    local want="${1:-orbit}" profile
    case "$want" in
        orbit) profile="$D1_SRC/tools/launcher/session-base.env" ;;   # the launcher's Orbit tile
        mission1) profile="$MACOS/mission1.env" ;;                      # the launcher's Mission 1 tile
        *) profile="$want" ;;
    esac
    [[ -f "$profile" ]] || profile="$D1_SRC/ps4/profiles/$want"
    [[ -f "$profile" ]] || die "no profile '$want' (orbit, mission1, or a profile file)"
    mkdir -p "$D1_DATA/staging/sensor-cache"
    python3 -I "$MACOS/d1-profile.py" "$profile" "$out/profile" REPO="$D1_SRC" FIXTURES="$D1_SRC/ps4/fixtures/56578" \
        PROFILES="$D1_SRC/ps4/profiles" RUN="$out" BIN="$bin" STAGING="$D1_DATA/staging" ROOT="$D1_DATA" \
        TOOLS="$D1_DATA/tools" WORKSPACE="$D1_DATA" || die "the profile could not be read"
    ACTIVITY="$(awk -F= '$1=="ACTIVITY"{print substr($0, index($0,"=")+1)}' "$out/profile/launch.env")"
    export D1_ACTIVITY_HOST=1 D1_AH_HOST_TOKEN=0xD1A0000000000001 D1_AH_HOST_TEXT=d1ah-d1a0000000000001 D1_AH_PORT=4110
    [[ -n "$ACTIVITY" ]] && export D1_AH_ACTIVITY="$ACTIVITY"
    local kv k v
    while IFS= read -r kv; do
        [[ -n "$kv" ]] || continue; k="${kv%%=*}"; v="${kv#*=}"
        if [[ -z "$v" ]]; then unset "$k"; else export "$k=$v"; fi
    done < "$out/profile/server.env"
    env | grep -E '^D1_' | sort > "$out/server-environment.txt"

    install_traps

    # Every server listens on the host side of the network: HOST_IP (the lab address, or the contained 127.77.0.2),
    # with the game's ports 80 and 443 at p80/p443 (moved up by the offset in the contained network: no root).
    "$bin/shadnet-server" --bind 127.0.0.1:31313 </dev/null >"$out/shadnet.log" 2>"$out/shadnet.err.log" & pids+=($!)
    "$bin/d1-responder" --bind "$HOST_IP" --http-ports "$(p80),8080,31315,8788" --tls-ports "$(p443),32556" \
        --cert "$out/tls.crt" --key "$out/tls.key" </dev/null >"$out/responder.log" 2>"$out/responder.err.log" & pids+=($!)
    # The loopback responder: the emulator's own WebAPI and anything the game still sends to 127.0.0.1.
    ( unset D1_STORE D1_STORE_DIR D1_STORE_PLAYER D1_STORE_CONTROL D1_MP D1_REWARDS D1_AH_PUBLIC_INSTANCES_FILE
      exec "$bin/d1-responder" --bind 127.0.0.1 --http-ports "$(p80),8080,31315,8788" --tls-ports "$(p443),32556" \
        --cert "$out/tls.crt" --key "$out/tls.key" </dev/null >"$out/responder-loopback.log" 2>"$out/responder-loopback.err.log" ) & pids+=($!)
    local ah_args=(serve --bind "$HOST_IP:4110"); [[ -n "$ACTIVITY" ]] && ah_args+=(--activity "$ACTIVITY")
    "$bin/d1-activity-host" "${ah_args[@]}" </dev/null >"$out/activity-host.log" 2>"$out/activity-host.err.log" & pids+=($!)
    write_pidfile
    say "waiting for the servers and the activity host (up to 30 minutes: a mission schedule is encoded first; a progress line every 10 s)..."
    local ok=0 t=0 seen="" x
    while (( t < 1800 )); do
        if port_up "$HOST_IP" "$(p443)" && port_up "$HOST_IP" "$(p80)" && port_up 127.0.0.1 31313 &&
           port_up 127.0.0.1 31315 && port_up "$HOST_IP" 4110; then ok=1; break; fi
        for p in "${pids[@]}"; do kill -0 "$p" 2>/dev/null || die "a server exited early; see $out/*.err.log"; done
        if [[ -z "$seen" && "$(cat "$out/responder.log" 2>/dev/null)" == *"listening https://$HOST_IP:$(p443)"* ]]; then seen=$t; fi
        if [[ -n "$seen" ]] && (( t - seen >= 15 )) && ! port_up "$HOST_IP" "$(p443)"; then
            diagnose "$out"
            die "the responder says it listens on $HOST_IP:$(p443) (since ${seen}s) but connections fail; send the diagnostics above"
        fi
        (( t < 60 ? t % 10 == 0 : t % 60 == 0 )) && say "  ${t}s: $HOST_IP:$(p443) $(port_up "$HOST_IP" "$(p443)" && echo up || echo down); activity host :4110 $(port_up "$HOST_IP" 4110 && echo up || echo "down (a cold host builds its codecs first)")"
        sleep 1; t=$((t + 1))
    done
    if [[ $ok != 1 ]]; then
        diagnose "$out"
        die "servers not reachable after ${t}s; send the lines above and: tail -n 20 \"$out/responder.log\""
    fi
    say "servers up after ${t}s."
    # The game gets the CPU first when the activity host or the responders are busy at the same time.
    for p in "${pids[@]}"; do renice -n 10 -p "$p" >/dev/null 2>&1 || true; done
    say "servers up (shadNet, responders, activity host for ${ACTIVITY:-its default}; network: $NET). Starting the game; press X at the title."
    start_emulator "$out" "$out/profile/emulator.env"
    if [[ "$NET" == contained ]]; then confirm_contained "$out"; fi
    watch_progress "$out/emulator.log"
    wait "$EMU_PID" || true
}

# -- hosted: d1-relay stands in for the servers ------------------------------------------------------
# The relay's address, from the environment (D1_LAUNCHER_RELAY_URL) or launcher.env's D1_RELAY_URL (last line wins; blanks and a
# BOM tolerated). Printed, logged or written nowhere by this script.
read_relay_url() {
    local u="${D1_LAUNCHER_RELAY_URL:-}" f
    # The config folder first, then the release root (the tester folder), then the folder above this script.
    for f in "$CONF_DIR/launcher.env" "${D1_SRC:-/nonexistent}/launcher.env" "$HERE/../launcher.env"; do
        [[ -z "$u" && -f "$f" ]] || continue
        u="$(sed 's/^\xEF\xBB\xBF//; s/\r$//' "$f" |
             awk -F= '{k=$1; gsub(/^[ \t]+|[ \t]+$/, "", k)} k=="D1_RELAY_URL"{v=substr($0, index($0,"=")+1); gsub(/^[ \t]+|[ \t]+$/, "", v)} END{print v}')"
    done
    printf '%s' "$u"
}

# The address from the project's API with the tester key (the Windows launcher does the same: tools/launcher/src/hosted_win.cpp). The key
# goes in a header file (mode 600), never on a command line. The address is printed nowhere; only d1-relay's command line carries it.
RELAY_API="${D1_RELAY_API:-https://d1reimagined.com/api/tester/relay}"
fetch_relay_url() { # $1 = the key file
    local hdr body code msg url
    has_cmd curl || die "curl is needed to ask the project's API for the relay address"
    hdr="$(mktemp)"; body="$(mktemp)"; chmod 600 "$hdr" "$body"
    printf 'Authorization: Bearer %s\n' "$(tr -d '[:space:]' < "$1")" > "$hdr"
    code="$(curl -sS --max-time 20 -H "@$hdr" -o "$body" -w '%{http_code}' "$RELAY_API" 2>/dev/null || echo 000)"
    rm -f "$hdr"
    case "$code" in
        200) url="$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1])).get("relay_url",""))' "$body" 2>/dev/null || true)"
             rm -f "$body"
             [[ "$url" == wss://* && ${#url} -le 512 && "$url" != *[[:space:]\"\']* ]] || die "the project's API answered, but not with a usable relay address"
             printf '%s' "$url" ;;
        401|403|429|503)
             msg="$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1])).get("message",""))' "$body" 2>/dev/null || true)"
             rm -f "$body"
             die "the relay lookup said HTTP $code${msg:+: $msg}" ;;
        *)   rm -f "$body"; die "the relay lookup failed (HTTP $code): is the network up?" ;;
    esac
}

cmd_hosted() { # $1 = orbit | mission1, $2 = an activity index (mission1 only)
    set +x
    need D1_GAME; need D1_SRC; need D1_EMU
    local session="${1:-orbit}" activity="${2:-}" bin; bin="$(bin_dir)"
    resolve_emu
    # tower: on our servers the Tower is Mission 1's own start; the hosted set plays it and goes on to the Tower. Start-D1Session.ps1
    # (hostedTower, relay session = -Session) gives the relay --session tower and the same session-base.env emulator profile.
    case "$session" in orbit|mission1|tower) ;; *) die "hosted plays orbit, mission1 or tower" ;; esac
    if [[ -n "$activity" ]]; then
        [[ "$session" == mission1 && "$activity" =~ ^[0-9]+$ ]] && (( activity >= 1 && activity <= 65535 )) ||
            die "an activity index (1-65535, tools/launcher/activities.tsv) goes only with: hosted mission1 INDEX"
    fi
    [[ -f "$PATCH" ]] || die "missing $PATCH: run d1-linux.sh prepare hosted"
    [[ -x "$bin/d1-relay" ]] || die "missing $bin/d1-relay: cd $D1_SRC/ps4/d1-server && cargo build --release"
    [[ -x "$EMU_EXE" ]] || die "no emulator at $EMU_EXE: build the emulator (linux/README.md)"

    # The tester key is only checked for being there: it is never printed, logged or copied; the relay gets the file's path.
    local keyfile="" f key1
    for f in "$CONF_DIR/tester-key" "$CONF_DIR/tester-key.txt"; do [[ -f "$f" ]] && { keyfile="$f"; break; }; done
    [[ -n "$keyfile" ]] || die "no tester key: put it in $CONF_DIR/tester-key (one line, chmod 600). Get one with /tester-key in our Discord."
    IFS= read -r key1 < "$keyfile" || true
    [[ -n "${key1//[[:space:]]/}" ]] || die "the tester key file is empty: $keyfile"
    unset key1
    [[ "$(stat -c %a "$keyfile" 2>/dev/null)" =~ ^[0-7]00$ ]] || say "NOTE: $keyfile can be read by other users: chmod 600 it"
    local _d1_relay_url; _d1_relay_url="$(read_relay_url)"
    if [[ -z "$_d1_relay_url" ]]; then _d1_relay_url="$(fetch_relay_url "$keyfile")"; fi
    [[ -n "$_d1_relay_url" ]] || die "no relay address: add D1_RELAY_URL=... to $CONF_DIR/launcher.env, or set D1_LAUNCHER_RELAY_URL for one run"
    # Nothing else may carry the address, the key or an ambient D1_SERVERS/D1_RELAY_* setting on to the emulator.
    unset D1_LAUNCHER_RELAY_URL D1_RELAY_URL D1_RELAY_KEY D1_SERVERS
    local v; for v in $(compgen -e | grep '^D1_RELAY_' || true); do unset "$v"; done

    # The install id: one lowercase UUIDv4 line, made once and kept. The release: RELEASE.txt's first line, when there is one.
    local idfile="$CONF_DIR/install-id" id="" release="" rel
    [[ -f "$idfile" ]] && IFS= read -r id < "$idfile" || true
    if ! [[ "$id" =~ ^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$ ]]; then
        id="$(cat /proc/sys/kernel/random/uuid)"
        mkdir -p "$CONF_DIR"; printf '%s\n' "$id" > "$idfile"
    fi
    for rel in "$D1_SRC/RELEASE.txt" "$HERE/../RELEASE.txt"; do
        if [[ -f "$rel" ]]; then release="$(head -n 1 "$rel" | sed -n 's/.*tester release \([^[:space:]]*\).*/\1/p')"; break; fi
    done

    choose_net hosted || exit 1
    # With the lab network the relay listens on the lab address (its default), as the Windows boot does without a contained emulator.
    check_net
    if pgrep -x shadps4 >/dev/null || pgrep -x d1-relay >/dev/null; then
        die "a game or relay is already running (close the game window and wait a few seconds)"
    fi

    out="$D1_DATA/runs/$(date -u +%Y%m%d-%H%M%S)-hosted"; mkdir -p "$out"
    mkdir -p "$D1_DATA/staging"
    python3 -I "$MACOS/d1-profile.py" "$D1_SRC/tools/launcher/session-base.env" "$out/profile" REPO="$D1_SRC" \
        FIXTURES="$D1_SRC/ps4/fixtures/56578" PROFILES="$D1_SRC/ps4/profiles" RUN="$out" BIN="$bin" STAGING="$D1_DATA/staging" \
        ROOT="$D1_DATA" TOOLS="$D1_DATA/tools" WORKSPACE="$D1_DATA" || die "the profile could not be read"
    install_traps

    local _d1_relay_args=(client --url "$_d1_relay_url" --key-file "$keyfile" --install-id "$id" --release "$release" --session "$session")
    if [[ "$NET" == contained ]]; then _d1_relay_args+=(--lab-addr "$CONTAINED_HOST" --loop-ports 31313,31315); fi
    if (( OFFSET > 0 )); then _d1_relay_args+=(--low-port-offset "$OFFSET"); fi
    [[ -z "$activity" ]] || _d1_relay_args+=(--activity "$activity")
    # The address is on d1-relay's own command line and nowhere else.
    "$bin/d1-relay" "${_d1_relay_args[@]}" </dev/null >"$out/relay.log" 2>"$out/relay.err.log" & local relay=$!; pids+=("$relay")
    unset _d1_relay_url _d1_relay_args
    say "connecting to our servers (the first start of a session can take a few minutes)..."
    local t=0 line="" bad=""
    while (( t < 300 )); do
        line="$(grep -hE '^d1-relay: ready session=\S+ slot=[0-9]+[[:space:]]*$' "$out/relay.log" "$out/relay.err.log" 2>/dev/null | head -n 1 || true)"
        [[ -z "$line" ]] || break
        bad="$(grep -hE '^d1-relay: (refused: |cannot bind )' "$out/relay.log" "$out/relay.err.log" 2>/dev/null | head -n 1 || true)"
        if [[ -z "$bad" ]] && ! kill -0 "$relay" 2>/dev/null; then
            bad="d1-relay exited before it was ready"
        fi
        if [[ -n "$bad" ]]; then
            case "$bad" in
                *"refused: server full"*) say "Hosted servers: $bad"; say "All places are taken: wait a while and start again."; exit 75 ;;
                *"refused: unknown key"*) say "Hosted servers: $bad"; say "Check your tester key with /tester-key in our Discord."; exit 76 ;;   # as Start-D1ContainedBoot.ps1:108
                *"cannot bind"*) die "Hosted servers: $bad (a port below 1024 needs: d1-linux.sh net-up ports; or a build with the contained network)" ;;
                *) die "Hosted servers: $bad (the relay's own lines are in $out/relay.log and relay.err.log; they may name our servers, so do not post them as they are)" ;;
            esac
        fi
        sleep 1; t=$((t + 1))
    done
    [[ -n "$line" ]] || die "Hosted servers: d1-relay was not ready after ${t}s"
    say "relay ready (${line#d1-relay: ready }; network: $NET). Starting the game; press X at the title."
    start_emulator "$out" "$out/profile/emulator.env"
    if [[ "$NET" == contained ]]; then confirm_contained "$out"; fi
    watch_progress "$out/emulator.log"
    wait "$EMU_PID" || true
}

cmd_perfcheck() {
    local pid run rep
    has_cmd perf || die "perfcheck needs perf (Fedora: sudo dnf install perf; Ubuntu: sudo apt install linux-tools-generic)"
    pid="$(pgrep -x shadps4 | head -n 1)" || die "the game is not running: start it with run or hosted, get into the game, then run perfcheck from a second terminal"
    run="$(ls -dt "$D1_DATA"/runs/*/ 2>/dev/null | head -n 1)"; run="${run%/}"
    [[ -n "$run" ]] || die "no run folder under $D1_DATA/runs"
    rep="$run/perfcheck-$(date +%H%M%S).txt"
    say "measuring for about 15 s; keep playing (move around) while it runs..."
    { set +e +o pipefail
        echo "# GPU / driver lines from the log"
        grep -iE "Vulkan (instance|device|api)|GPU|driver" "$run/emulator.log" | head -n 6 | cut -c1-200
        echo "# busiest processes (%CPU: 100 = one core)"
        ps -A -o pid,%cpu,rss,comm --sort=-%cpu | head -n 10
        echo "# shadps4 threads above 3% of a core"
        ps -L -o tid,%cpu,comm -p "$pid" | awk 'NR==1{print; next} $2+0>=3'
        echo "# where shadps4's time goes (perf, 10 s; heaviest first)"
        if perf record -o "$run/perf.data" -F 99 -g -p "$pid" -- sleep 10 >/dev/null 2>&1; then
            perf report -i "$run/perf.data" --stdio --no-children --sort symbol 2>/dev/null | grep -v '^#' | grep -v '^$' | head -n 30
        else
            echo "perf could not attach (the kernel may need: sudo sysctl kernel.perf_event_paranoid=1)"
        fi
    } 2>&1 | tee "$rep"
    say "saved: $rep"
}

# What tools/item_manager/item_manager.py needs to find this script's runs and the game's data (the launcher's Items button reads it;
# by hand: env $(d1-linux.sh items-env) python3 tools/item_manager/item_manager.py). Only KEY=VALUE lines, nothing secret.
cmd_items_env() {
    need D1_SRC
    printf 'D1_STAGING=%s\nD1_ORACLE=%s\nD1_EBOOT=%s\n' "$D1_DATA/runs" "$(bin_dir)/d1-oracle" "$ELF"
    [[ -z "${D1_GAME:-}" ]] || printf 'D1_GAME=%s\n' "$D1_GAME"
    # A run that sets no D1_STORE_DIR saves Guardians where the responder defaults to on Linux (~/.d1reimagined/player-store), which is not
    # where the item manager looks without being told. A run that sets its own folder (the full-game profile) is found from its run folder.
    local newest set_dir=""
    newest="$(ls -1d "$D1_DATA"/runs/*/ 2>/dev/null | grep -v -- '-hosted/$' | tail -1 || true)"
    [[ -z "$newest" ]] || set_dir="$(cat "$newest/server-environment.txt" "$newest/profile/server.env" 2>/dev/null | grep '^D1_STORE_DIR=.' || true)"
    if [[ -z "$set_dir" && -d "$HOME/.d1reimagined/player-store" ]]; then
        printf 'D1_STORE_DIR=%s\n' "$HOME/.d1reimagined/player-store"
    fi
}

cmd_status() {
    has_cmd ip || say "note: the ip command is missing (iproute2)"
    has_lab && say "lab address: $LAB_IP on lo" || say "lab address: not set (only needed without the contained network)"
    has_hosts && say "hosts redirects: present" || say "hosts redirects: missing (only needed without the contained network)"
    say "ports below 1024 for ordinary programs: $( low_ports_ok && echo yes || echo "no (start $(port_start))" ) (only needed for the lab network)"
    resolve_emu 2>/dev/null || true
    if [[ -n "${D1_EMU:-}" && -f "$EMU_EXE" ]]; then
        choose_net hosted 2>/dev/null || true
        say "emulator: $EMU_EXE; network for hosted: $NET$( (( OFFSET > 0 )) && echo ", ports 80/443 at +$OFFSET" ); for run (This PC): $( [[ "${D1_LINUX_NET:-auto}" == contained ]] && echo "contained (untested)" || echo lab )"
    else
        say "emulator: not found (set D1_EMU to the folder holding shadps4; linux/README.md says how to build it)"
    fi
    say "emulator user folder: $EMU_USER$( [[ -f "$EMU_USER/config.json" ]] && echo " (config.json present)" || echo " (no config.json yet: start the emulator once)" )"
    local f; for f in "$ELF" "$MANIFEST" "$PATCH"; do [[ -f "$f" ]] && say "ok: $f" || say "missing: $f"; done
    local kf="missing"; for f in "$CONF_DIR/tester-key" "$CONF_DIR/tester-key.txt"; do [[ -s "$f" ]] && kf="present"; done
    local ru="asked of the project's API"; [[ -n "$(read_relay_url)" ]] && ru="set in launcher.env"   # only whether it is there, never its value
    say "hosted play: tester key $kf; relay address $ru; d1-relay $( [[ -n "${D1_SRC:-}" && -x "$(bin_dir)/d1-relay" ]] && echo built || echo "not built" )"
    local a p
    for a in "$LAB_IP" "$CONTAINED_HOST" 127.0.0.1; do for p in 80 443 4110 8080 20080 20443 31313 31315 32556; do
        port_up "$a" "$p" && say "listening: $a:$p"
    done; done; true
}

case "${1:-}" in
    prepare) cmd_prepare "${2:-}" ;; net-up) cmd_net_up "${2:-}" ;; net-down) cmd_net_down ;;
    config) cmd_config ;; run) cmd_run "${2:-}" ;; hosted) cmd_hosted "${2:-orbit}" "${3:-}" ;;
    status) cmd_status ;; perfcheck) cmd_perfcheck ;; items-env) cmd_items_env ;;
    *) sed -n '3,18p' "$0"; exit 2 ;;
esac
