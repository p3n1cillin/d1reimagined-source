#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
# d1-mac.sh - Project Tiger on macOS (Apple Silicon): the macOS stand-in for the Windows tester flow
# (d1-tester-setup.ps1 -MakeManifest, d1-lab-net.cmd, Start-D1ContainedBoot.ps1 -LabIp 10.77.0.2).
#
#   d1-mac.sh prepare    plain ELF + served manifest from your dump (once)
#   d1-mac.sh net-up     lo0 alias 10.77.0.2 + hosts redirects (sudo, once per boot of the Mac; needs brew install socat)
#   d1-mac.sh net-down   undo net-up (sudo)
#   d1-mac.sh config     emulator config.json + users.json: local shadNet on (backs both up first)
#   d1-mac.sh run [orbit|mission1|PROFILE]  servers + activity host + emulator, as the launcher's Orbit
#                        (default) or Mission 1 (A Guardian Rises) tile; Ctrl-C or closing the game stops all
#   d1-mac.sh tune fast [WxH]  speed settings in config.json: asynchronous, quieter logging and a lower
#                        internal resolution (default 1280x720); tune default puts them back; tune show
#   d1-mac.sh perfcheck  while the game runs (second Terminal tab): where the time goes, saved to the run folder
#
# Per-run knobs (environment or mac.env):
#   D1_MAC_EMU_ENV="K=V K=V"  extra emulator knobs after the profile's, e.g. "D1_FPS=30 D1_DRAW_STATS=1"
#   D1_MAC_VK_ICD=FILE.json   another Vulkan driver (an x86_64 or universal one, e.g. the LunarG SDK's MoltenVK)
#
# Controllers: add Terminal to System Settings > Privacy & Security > Input Monitoring, then quit and
# reopen Terminal. Without it macOS hands no gamepad to the emulator.
#   d1-mac.sh status     what is set up and what is listening
#
# Settings come from the environment or ~/.config/d1reimagined/mac.env (KEY=VALUE lines):
#   D1_GAME     the base dump folder (holds eboot.bin, sce_sys, packages)
#   D1_UPDATE   the update folder (default: $D1_GAME-UPDATE)
#   D1_SRC      the project-tiger-source checkout
#   D1_EMU      the folder holding the built shadps4 (build-d1)
#   D1_DATA     where generated files and run folders go (default ~/Library/Application Support/D1Reimagined)
#
# Containment note: the Windows setup also firewalls the emulator off the internet. This script does
# the redirects and the lab address only (pf is not used: on macOS it dropped the lab address's traffic). Nothing here talks to
# any public service: every Destiny/PSN name in d1-hosts.txt resolves to the lab address.
set -euo pipefail

LAB_IP=10.77.0.2
BEGIN='# >>> D1 local redirects (d1-mac.sh)'
END='# <<< D1 local redirects'
CONF="$HOME/.config/d1reimagined/mac.env"
[[ -f "$CONF" ]] && set -a && . "$CONF" && set +a
D1_DATA="${D1_DATA:-$HOME/Library/Application Support/D1Reimagined}"
D1_UPDATE="${D1_UPDATE:-${D1_GAME:-}-UPDATE}"
EMU_USER="$HOME/Library/Application Support/shadPS4"
HERE="$(cd "$(dirname "$0")" && pwd)"
ELF="$D1_DATA/eboot-56578.elf"
MANIFEST="$D1_DATA/manifest-56578.bin"
PATCH="$D1_DATA/d1-lab-orbit-0133.xml"
PF_ANCHOR=com.apple/d1reimagined
PF_TOKEN="$D1_DATA/pf-token"
out=""
pids=()
root_pids=()
# Ports 80 and 443 need root on macOS; root socat relays forward them to the unprivileged responders.
RELAYS=("80 8080" "443 8443")
MANIFEST_PIN=50f2b13866773d7143f65218c3205179147406ac3d32d50c536028d9de515bb0

has_lab() { [[ "$(ifconfig lo0)" == *"inet $LAB_IP "* ]]; }
has_hosts() { [[ "$(cat /etc/hosts)" == *"$BEGIN"* ]]; }
# A port is up when a TCP connect to it succeeds (macOS nc: -z scan only, -G connect timeout).
port_up() { nc -z -G 2 "$1" "$2" >/dev/null 2>&1; }
say() { printf '%s\n' "$*"; }
die() { printf 'd1-mac: %s\n' "$*" >&2; exit 1; }
need() { [[ -n "${!1:-}" ]] || die "set $1 (environment or $CONF)"; }
bin_dir() { echo "$D1_SRC/ps4/d1-server/target/release"; }

cmd_prepare() {
    need D1_GAME; need D1_SRC
    [[ -d "$D1_UPDATE" ]] || die "no update folder at $D1_UPDATE (set D1_UPDATE)"
    local pkg; pkg="$(bin_dir)/d1-pkg"
    [[ -x "$pkg" ]] || die "build the servers first: cd $D1_SRC/ps4/d1-server && cargo build --release"
    mkdir -p "$D1_DATA"
    # The 01.33 executable is the update's; fall back to the base's for a merged dump.
    local eboot="$D1_UPDATE/eboot.bin"; [[ -f "$eboot" ]] || eboot="$D1_GAME/eboot.bin"
    python3 -I "$HERE/d1-self-to-elf.py" "$eboot" "$ELF"
    say "building the served manifest (can take a while)..."
    "$pkg" --dir "$D1_GAME/packages" --dir "$D1_UPDATE/packages" manifest --allow-overflow -o "$MANIFEST.tmp"
    mv "$MANIFEST.tmp" "$MANIFEST"
    local sha; sha="$(shasum -a 256 "$MANIFEST" | cut -d' ' -f1)"
    if [[ "$sha" == "$MANIFEST_PIN" ]]; then say "ok: manifest matches the pinned 56578 manifest"
    else say "NOTE: manifest sha256 $sha differs from the CUSA00219 pin (expected for another region's packages; tell the developer)"; fi
    # The lab client patch with AppVer matched to a base+update dump (APP_VER 01.33).
    sed 's/AppVer="01.00"/AppVer="01.33"/g' "$D1_SRC/ps4/patches/CUSA00219-56578-lab-orbit.xml" > "$PATCH"
    say "ok: client patch $PATCH ($(grep -c 'AppVer="01.33"' "$PATCH") sections)"
}

hosts_names() { awk '/^[[:space:]]*127\.0\.0\.1[[:space:]]/ {print $2}' "$D1_SRC/tools/ps4_setup/d1-hosts.txt" | awk '!seen[$0]++'; }

write_hosts() { # $1 = target address, or empty to remove the block
    local tmp; tmp="$(mktemp)"
    awk -v b="$BEGIN" -v e="$END" '$0==b{s=1;next} $0==e{s=0;next} !s' /etc/hosts > "$tmp"
    if [[ -n "$1" ]]; then
        { echo "$BEGIN"; hosts_names | while read -r n; do printf '%-11s %s\n' "$1" "$n"; done; echo "$END"; } >> "$tmp"
    fi
    sudo cp /etc/hosts "/etc/hosts.d1-backup-$(date +%Y%m%d-%H%M%S)"
    sudo cp "$tmp" /etc/hosts; rm -f "$tmp"
    sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder 2>/dev/null || true
}

pf_off() { # remove the old pf rule and release the pf enable this script took (if any)
    sudo pfctl -a "$PF_ANCHOR" -F all >/dev/null 2>&1 || true
    if [[ -s "$PF_TOKEN" ]]; then sudo pfctl -X "$(cat "$PF_TOKEN")" >/dev/null 2>&1 || true; rm -f "$PF_TOKEN"; fi
}

cmd_net_up() {
    need D1_SRC
    has_lab || sudo ifconfig lo0 alias "$LAB_IP" netmask 255.255.255.255
    write_hosts "$LAB_IP"
    pf_off   # an earlier version used pf for port 80; pf drops the lab address's traffic, so it is removed
    command -v socat >/dev/null || say "NOTE: install socat for the port 80/443 relays: brew install socat"
    say "ok: $LAB_IP on lo0, $(hosts_names | wc -l | tr -d ' ') names -> $LAB_IP (undo: d1-mac.sh net-down)"
}

cmd_net_down() {
    need D1_SRC
    ! has_lab || sudo ifconfig lo0 -alias "$LAB_IP"
    write_hosts ""
    pf_off
    say "ok: lab address and redirects removed"
}

cmd_config() {
    need D1_SRC
    [[ -f "$EMU_USER/config.json" ]] || die "run the emulator once first so it writes $EMU_USER/config.json"
    local stamp; stamp="$(date +%Y%m%d-%H%M%S)"
    cp "$EMU_USER/config.json" "$EMU_USER/config.json.d1-backup-$stamp"
    [[ -f "$EMU_USER/users.json" ]] && cp "$EMU_USER/users.json" "$EMU_USER/users.json.d1-backup-$stamp"
    python3 -I - "$EMU_USER" "$D1_SRC/tools/ps4_setup/shadps4-config.d1.json" <<'PY'
import json, sys, pathlib
user, tmpl = pathlib.Path(sys.argv[1]), json.load(open(sys.argv[2]))
cfg_p = user / "config.json"; cfg = json.loads(cfg_p.read_text())
for sec, kv in tmpl.items():
    cfg.setdefault(sec, {}).update(kv)
gen = cfg.get("General", {})
for k in tmpl.get("Network", {}):   # the network keys live in Network only (d1/README.md)
    gen.pop(k, None)
cfg_p.write_text(json.dumps(cfg, indent=4) + "\n")
users_p = user / "users.json"
if users_p.exists():
    u = json.loads(users_p.read_text())
    for e in u.get("Users", {}).get("user", []):
        if e.get("user_id") == 1000:
            e.update(shadnet_enabled=True, shadnet_npid="D1Guardian", shadnet_password="d1-local")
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

cmd_run() {
    need D1_GAME; need D1_SRC; need D1_EMU
    local bin; bin="$(bin_dir)"
    for f in "$ELF" "$MANIFEST" "$PATCH"; do [[ -f "$f" ]] || die "missing $f: run d1-mac.sh prepare"; done
    for s in shadnet-server d1-responder; do [[ -x "$bin/$s" ]] || die "missing $bin/$s: cargo build --release"; done
    has_lab || die "$LAB_IP is not on lo0: run d1-mac.sh net-up"
    has_hosts || die "hosts redirects missing: run d1-mac.sh net-up"
    [[ ! -s "$PF_TOKEN" ]] || die "the old pf rule is still active: run d1-mac.sh net-up again (it removes it)"
    command -v socat >/dev/null || die "socat is needed for the port 80/443 relays: brew install socat"
    if [[ -n "${D1_MAC_VK_ICD:-}" ]]; then
        local lib
        lib="$(python3 -I -c 'import json,sys,os; p=sys.argv[1]; l=json.load(open(p))["ICD"]["library_path"]; print(l if os.path.isabs(l) or "/" not in l else os.path.normpath(os.path.join(os.path.dirname(p), l)))' "$D1_MAC_VK_ICD")" \
            || die "D1_MAC_VK_ICD: cannot read $D1_MAC_VK_ICD"
        [[ "$lib" != /* || "$(lipo -archs "$lib" 2>/dev/null)" == *x86_64* ]] \
            || die "D1_MAC_VK_ICD: $lib has no x86_64 code (the emulator runs as x86_64; use a universal build such as the LunarG SDK's)"
    fi
    say "sudo is needed for the two port relays (80 and 443 need root on macOS):"
    sudo -v || die "sudo refused"
    # Leftovers of an earlier run that ended without its cleanup (Terminal closed, Mac slept): only
    # this project's own servers and relays, matched by their exact program names and arguments.
    local stale=""
    pgrep -f "socat TCP-LISTEN:(80|443),bind=($LAB_IP|127\.0\.0\.1)" >/dev/null && stale="relays"
    pgrep -f "$bin/(d1-responder|shadnet-server|d1-activity-host)" >/dev/null && stale="$stale servers"
    if [[ -n "$stale" ]]; then
        say "stopping leftovers of an earlier run:$stale"
        sudo pkill -f "socat TCP-LISTEN:(80|443),bind=($LAB_IP|127\.0\.0\.1)" 2>/dev/null || true
        pkill -f "$bin/(d1-responder|shadnet-server|d1-activity-host)" 2>/dev/null || true
        sleep 2
    fi
    local busy="" a p
    for a in "$LAB_IP" 127.0.0.1; do for p in 80 443 8080 8443 8788 3075 31313 31315 32556; do
        port_up "$a" "$p" && busy="$busy $a:$p"
    done; done
    [[ -z "$busy" ]] || die "server ports already in use:$busy (an earlier run still going? pkill -f d1-responder; pkill -f shadnet-server)"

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

    # The canonical responder knobs (Start-D1ContainedBoot.ps1, tester mode, -LabIp).
    export D1_REPO="$D1_SRC" D1_BUILDS="$D1_SRC/ps4/capture-rig/builds.json" D1_BUILD=later-56578
    export D1_ACCOUNT_SOID=0xD100000000000001 D1_CHARACTER_SOID=0xD100000000000101 D1_503_SOID=1
    export D1_CHARACTER_LIFECYCLE=1 D1_PUSH_CHARACTER=1 D1_PUSH_FAMILY=4,3 D1_PUSH_AT=echo D1_ACTIVITY_HOST=0
    export D1_IP="$LAB_IP" D1_BAP_IP="$LAB_IP" D1_CLIENT_IP="$LAB_IP" D1_MANIFEST_FILE="$MANIFEST" D1_EBOOT="$ELF"
    export D1_UPLOAD_DIR="$out/uploads" D1_CHARACTER_TRANSCRIPT_DIR="$out/character-transcripts"
    unset D1_PROFILE_FILE
    export D1_RESPONDER_LOG_TIME=1   # timestamps in the responder logs

    # The launch profile (d1-full-game.ps1's format), as Destiny.exe's Orbit session serves it, plus the
    # activity host's own knobs (Start-D1ContainedBoot.ps1 -ActivityHost). The profile's lines win.
    local profile="${1:-orbit}"
    case "$profile" in
        orbit) profile="$D1_SRC/tools/launcher/session-base.env" ;;   # the launcher's Orbit tile
        mission1) profile="$HERE/mission1.env" ;;                       # the launcher's Mission 1 tile
    esac
    [[ -f "$profile" ]] || profile="$D1_SRC/ps4/profiles/$1"
    [[ -f "$profile" ]] || die "no profile '$1' (orbit, mission1, or a profile file)"
    mkdir -p "$D1_DATA/staging/sensor-cache"
    python3 -I "$HERE/d1-profile.py" "$profile" "$out/profile" REPO="$D1_SRC" FIXTURES="$D1_SRC/ps4/fixtures/56578" \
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

    cleanup() {
        trap - EXIT INT TERM
        say "stopping: ${pids[*]:-}"
        for p in "${pids[@]:-}"; do [[ -n "$p" ]] && kill "$p" 2>/dev/null || true; done
        for p in "${root_pids[@]:-}"; do [[ -n "$p" ]] && sudo kill "$p" 2>/dev/null || true; done
        sudo pkill -f "socat TCP-LISTEN:(80|443),bind=($LAB_IP|127\.0\.0\.1)" 2>/dev/null || true
        sleep 1
        for p in "${pids[@]:-}"; do [[ -n "$p" ]] && kill -9 "$p" 2>/dev/null || true; done
        say "run folder: $out"
    }
    trap cleanup EXIT INT TERM

    "$bin/shadnet-server" --bind 127.0.0.1:31313 </dev/null >"$out/shadnet.log" 2>"$out/shadnet.err.log" & pids+=($!)
    "$bin/d1-responder" --bind "$LAB_IP" --http-ports 8080,31315,8788 --tls-ports 8443,32556 --cert "$out/tls.crt" --key "$out/tls.key" </dev/null \
        >"$out/responder.log" 2>"$out/responder.err.log" & pids+=($!)
    # The loopback responder: the emulator's own WebAPI and anything the game still sends to 127.0.0.1.
    ( unset D1_STORE D1_STORE_DIR D1_STORE_PLAYER D1_STORE_CONTROL D1_MP D1_REWARDS D1_AH_PUBLIC_INSTANCES_FILE
      exec "$bin/d1-responder" --bind 127.0.0.1 --http-ports 8080,31315,8788 --tls-ports 8443,32556 --cert "$out/tls.crt" --key "$out/tls.key" </dev/null \
        >"$out/responder-loopback.log" 2>"$out/responder-loopback.err.log" ) & pids+=($!)

    local a r
    for a in "$LAB_IP" 127.0.0.1; do for r in "${RELAYS[@]}"; do
        set -- $r
        sudo socat "TCP-LISTEN:$1,bind=$a,reuseaddr,fork" "TCP:$a:$2" </dev/null \
            >"$out/relay-$a-$1.log" 2>&1 & root_pids+=($!)
    done; done
    local ah_args=(serve --bind "$LAB_IP:4110"); [[ -n "$ACTIVITY" ]] && ah_args+=(--activity "$ACTIVITY")
    "$bin/d1-activity-host" "${ah_args[@]}" </dev/null >"$out/activity-host.log" 2>"$out/activity-host.err.log" & pids+=($!)
    say "waiting for the servers and the activity host (up to 30 minutes: a mission schedule is encoded first; a progress line every 10 s)..."
    local ok=0 t=0 seen443=""
    while (( t < 1800 )); do
        if port_up "$LAB_IP" 8443 && port_up 127.0.0.1 8443 && port_up 127.0.0.1 31313 &&
           port_up "$LAB_IP" 443 && port_up "$LAB_IP" 80 && port_up "$LAB_IP" 4110; then ok=1; break; fi
        for p in "${pids[@]}"; do kill -0 "$p" 2>/dev/null || die "a server exited early; see $out/*.err.log"; done
        local logged; logged="$(grep -c "listening" "$out/responder.log" 2>/dev/null || true)"
        if [[ -z "$seen443" && "$(cat "$out/responder.log" 2>/dev/null)" == *"listening https://$LAB_IP:8443"* ]]; then seen443=$t; fi
        if [[ -n "$seen443" ]] && (( t - seen443 >= 15 )) && ! port_up "$LAB_IP" 8443; then
            for x in "$LAB_IP 443" "$LAB_IP 8443" "$LAB_IP 80" "$LAB_IP 8080" "$LAB_IP 4110" "127.0.0.1 31313" "127.0.0.1 443"; do
                port_up $x && say "  up:   $x" || say "  DOWN: $x"
            done
            diagnose "$out"
            die "the responder says it listens on $LAB_IP:8443 (since ${seen443}s) but connections fail; send the diagnostics above"
        fi
        (( t < 60 ? t % 10 == 0 : t % 60 == 0 )) && say "  ${t}s: responder lines saying listening: $logged; $LAB_IP:8443 $(port_up "$LAB_IP" 8443 && echo up || echo down); activity host :4110 $(port_up "$LAB_IP" 4110 && echo up || echo "down (a cold host builds its codecs first)")"
        sleep 1; t=$((t + 1))
    done
    if [[ $ok != 1 ]]; then
        for x in "$LAB_IP 443" "$LAB_IP 8443" "$LAB_IP 80" "$LAB_IP 8080" "$LAB_IP 4110" "127.0.0.1 31313" "127.0.0.1 443"; do
            port_up $x && say "  up:   $x" || say "  DOWN: $x"
        done
        diagnose "$out"
        die "servers not reachable after ${t}s; send the lines above and: tail -n 20 \"$out/responder.log\""
    fi
    say "servers up after ${t}s."
    # The game gets the CPU first when the activity host or the responders are busy at the same time.
    for p in "${pids[@]}"; do renice -n 10 -p "$p" >/dev/null 2>&1 || true; done
    say "servers up (shadNet, responders, activity host for ${ACTIVITY:-its default}). Starting the game; press X at the title."

    ( cd "$D1_EMU"
      while IFS= read -r kv; do
          [[ -n "$kv" ]] || continue; k="${kv%%=*}"; v="${kv#*=}"
          if [[ -z "$v" ]]; then unset "$k"; else export "$k=$v"; fi
      done < "$out/profile/emulator.env"
      # macOS: read gamepads as HID devices (needs Terminal in Input Monitoring); Apple's Game Controller
      # framework registered an Xbox Elite Series 2 but passed none of its input. Override with SDL_JOYSTICK_MFI=1.
      export SDL_JOYSTICK_MFI="${SDL_JOYSTICK_MFI:-0}"
      for kv in ${D1_MAC_EMU_ENV:-}; do [[ "$kv" == *=* ]] && export "$kv"; done
      if [[ -n "${D1_MAC_VK_ICD:-}" ]]; then
          export VK_DRIVER_FILES="$D1_MAC_VK_ICD" VK_ICD_FILENAMES="$D1_MAC_VK_ICD"
          echo "d1-mac: Vulkan driver from $D1_MAC_VK_ICD"
      fi
      env | grep -E '^(D1_|VK_)' | sort > "$out/emulator-environment.txt"
      D1_GUEST_IP="$LAB_IP" exec ./shadps4 --show-fps -p "$PATCH" -g "$D1_GAME/eboot.bin" ) \
        >"$out/emulator.log" 2>&1 & local emu=$!; pids+=($emu)
    # Progress, as the game logs it.
    tail -n +1 -F "$out/emulator.log" 2>/dev/null | grep --line-buffered -oE "(Entering state '[^']*'|for reason 'error\.[a-z_]+')" &
    pids+=($!)
    wait "$emu" || true
}

diagnose() { # $1 = run folder
    say "--- diagnostics (also saved to $1/diagnostics.txt)"
    { set +e +o pipefail
        echo "# processes (STAT: R/S running, T stopped)"
        ps -o pid,stat,etime,command -p "$(IFS=,; echo "${pids[*]}")" 2>&1 | cut -c1-160
        echo "# sockets macOS lists for 443 / 8080 / 31313"
        netstat -an -p tcp 2>/dev/null | grep -i listen | grep -E "[.:](80|443|8080|8443|31313)[[:space:]]" | cut -c1-120
        echo "# open files per server (limit: $(ulimit -n))"
        for p in "${pids[@]}"; do echo "$p: $(lsof -p "$p" 2>/dev/null | wc -l | tr -d ' ') open"; done
        echo "# connects"
        for x in "$LAB_IP 443" "$LAB_IP 8443" "$LAB_IP 80" "$LAB_IP 8080" "127.0.0.1 443" "127.0.0.1 31313"; do
            echo "nc $x: $(nc -vz -G 3 $x 2>&1 | tail -n 1)"
        done
        echo "curl http://$LAB_IP:8080/ : $(curl -s -o /dev/null -w '%{http_code}' --max-time 4 "http://$LAB_IP:8080/" 2>&1; echo " exit=$?")"
        echo "# pf"
        sudo -n pfctl -s info 2>/dev/null | grep -i status || echo "(pf status needs sudo)"
        echo "# network filters / VPNs"
        systemextensionsctl list 2>/dev/null | grep -i -E "network|filter|vpn" | cut -c1-160 || true
        scutil --nc list 2>/dev/null | grep -i connected | cut -c1-160 || true
    } 2>&1 | tee "$1/diagnostics.txt" || true
}

QUIET_FILTER="*:warning Tty:info Core:info Frontend:info Config:info Lib.VideoOut:info"

cmd_tune() { # $1 = fast | default | show, $2 = WxH for fast
    [[ -f "$EMU_USER/config.json" ]] || die "no $EMU_USER/config.json yet: run the emulator once"
    local w=1280 h=720
    if [[ "$1" == fast && -n "$2" ]]; then
        [[ "$2" =~ ^([0-9]+)x([0-9]+)$ ]] || die "tune fast WxH, e.g. 1600x900"
        w="${BASH_REMATCH[1]}"; h="${BASH_REMATCH[2]}"
    fi
    case "$1" in fast|default) cp "$EMU_USER/config.json" "$EMU_USER/config.json.d1-backup-$(date +%Y%m%d-%H%M%S)" ;; show) ;;
        *) die "tune fast [WxH] | tune default | tune show" ;; esac
    python3 -I - "$EMU_USER/config.json" "$1" "$w" "$h" "$QUIET_FILTER" <<'PY'
import json, sys, pathlib
p, mode, w, h, quiet = pathlib.Path(sys.argv[1]), sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
cfg = json.loads(p.read_text())
log, gpu = cfg.setdefault("Log", {}), cfg.setdefault("GPU", {})
if mode == "fast":
    # Every log line was written twice (Terminal and shad_log.txt) on the game's own threads.
    log.update(sync=False, filter=quiet, skip_duplicate=True)
    gpu.update(internal_screen_width=w, internal_screen_height=h)
elif mode == "default":
    log.update(sync=True, filter="")
    gpu.update(internal_screen_width=1920, internal_screen_height=1080)
if mode != "show":
    p.write_text(json.dumps(cfg, indent=4) + "\n")
print(f"log: sync={log.get('sync', True)} filter={log.get('filter', '') or '(everything at info)'}")
print(f"render resolution: {gpu.get('internal_screen_width')}x{gpu.get('internal_screen_height')} "
      f"(window {gpu.get('window_width')}x{gpu.get('window_height')}); present mode {gpu.get('present_mode', 'Mailbox')}")
print(f"pipeline cache: {cfg.get('Vulkan', {}).get('pipeline_cache_enabled')}")
PY
}

cmd_perfcheck() {
    local pid run rep
    need D1_EMU
    pid="$(pgrep -x shadps4 | head -n 1)" || die "the game is not running: start it with run, get into the mission, then run perfcheck from a second Terminal tab"
    run="$(ls -dt "$D1_DATA"/runs/*/ 2>/dev/null | head -n 1)"; run="${run%/}"
    [[ -n "$run" ]] || die "no run folder under $D1_DATA/runs"
    rep="$run/perfcheck-$(date +%H%M%S).txt"
    say "measuring for about 15 s; keep playing (move around) while it runs..."
    { set +e +o pipefail
        echo "# builds (both should be release builds)"
        echo "shadps4: $(grep -E '^CMAKE_BUILD_TYPE' "$D1_EMU/CMakeCache.txt" 2>/dev/null || echo 'no CMakeCache.txt next to it') / $(lipo -archs "$D1_EMU/shadps4" 2>/dev/null)"
        find "$D1_EMU" -name intro-buildoptions.json -path '*kosmickrisp*' 2>/dev/null | head -n 1 | while read -r j; do
            python3 -I -c 'import json,sys; o={x["name"]:x["value"] for x in json.load(open(sys.argv[1]))}; print("KosmicKrisp (Mesa):", {k:o.get(k) for k in ("buildtype","optimization","debug","b_ndebug")})' "$j"
        done
        echo "Vulkan driver file: $(lipo -archs "$D1_EMU/libvulkan_kosmickrisp.dylib" 2>/dev/null); this run: $(grep -m1 '^VK_DRIVER_FILES=' "$run/emulator-environment.txt" 2>/dev/null || echo 'KosmicKrisp (bundled)')"
        echo "# GPU / driver lines from the log"
        grep -iE "kosmickrisp|moltenvk|Apple M[0-9]|Vulkan (instance|device|api)" "$run/emulator.log" | head -n 6 | cut -c1-200
        echo "# hitch watchdog (EU fix): $(grep -m1 -oE 'D1 hitch detector: [^;]*' "$run/emulator.log" || echo 'no line yet')"
        echo "# power"
        pmset -g | grep -iE "lowpowermode|powermode"; pmset -g batt | head -n 2; pmset -g therm | grep -i limit
        echo "# busiest processes (%CPU: 100 = one core)"
        ps -A -o pid,%cpu,rss,comm -r | head -n 10
        echo "# shadps4 threads above 3% of a core"
        ps -M -p "$pid" | awk 'NR==1{print; next} {for(i=1;i<=NF;i++) if($i ~ /^[0-9]+\.[0-9]+$/){ if($i+0>=3) print; break }}'
        echo "# log volume"
        local a b
        a=$(stat -f %z "$run/emulator.log"); sleep 5; b=$(stat -f %z "$run/emulator.log")
        echo "emulator output: $(( (b - a) / 5 )) bytes/s ($(( b / 1048576 )) MB so far); shadPS4 log folder: $(du -sh "$EMU_USER/log" 2>/dev/null | cut -f1)"
        echo "most frequent lines in the last 2000:"
        tail -n 2000 "$run/emulator.log" | sed -E 's/^\[[^]]*\] *//; s/[0-9a-fx]{4,}/#/g' | cut -c1-110 | sort | uniq -c | sort -rn | head -n 8
        echo "# draw stats (only with D1_MAC_EMU_ENV=\"D1_DRAW_STATS=1\")"
        grep -E "D1 (draw|frame split|draw phases|guest faults)" "$run/emulator.log" | tail -n 8 | cut -c1-400
        echo "# where shadps4's time goes (sample, 5 s; heaviest call stacks first)"
        if sample "$pid" 5 -file "$run/sample.txt" >/dev/null 2>&1; then
            awk '/Sort by top of stack/{f=1} f' "$run/sample.txt" | head -n 30
            echo "(full call tree: $run/sample.txt)"
        else
            echo "sample could not attach (run it as: sudo sample $pid 5 -file sample.txt)"
        fi
    } 2>&1 | tee "$rep"
    say "saved: $rep"
}

cmd_status() {
    has_lab && say "lab address: $LAB_IP on lo0" || say "lab address: not set"
    has_hosts && say "hosts redirects: present" || say "hosts redirects: missing"
    [[ -s "$PF_TOKEN" ]] && say "old pf rule: STILL ACTIVE (run net-up to remove it)" || say "old pf rule: none (good)"
    command -v socat >/dev/null && say "socat: installed" || say "socat: missing (brew install socat)"
    for f in "$ELF" "$MANIFEST" "$PATCH"; do [[ -f "$f" ]] && say "ok: $f" || say "missing: $f"; done
    local a p
    for a in "$LAB_IP" 127.0.0.1; do for p in 80 443 8080 8443 31313 31315 32556; do
        port_up "$a" "$p" && say "listening: $a:$p"
    done; done; true
}

case "${1:-}" in
    prepare) cmd_prepare ;; net-up) cmd_net_up ;; net-down) cmd_net_down ;;
    config) cmd_config ;; run) cmd_run "${2:-}" ;; status) cmd_status ;;
    tune) cmd_tune "${2:-show}" "${3:-}" ;; perfcheck) cmd_perfcheck ;;
    *) sed -n '3,20p' "$0"; exit 2 ;;
esac
