<!-- SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# Project Tiger on Linux

`d1-linux.sh` runs the game on Linux with a native Linux build of the project's shadPS4 fork. It is the Linux
counterpart of the Windows tester flow and of [the macOS runner](../macos/README.md). It plays two ways:

- **This PC** (`run`): the servers run on your machine, as **This PC** does on Windows.
- **Hosted** (`hosted`): the game plays on our servers (the VPS) through `d1-relay`, with your tester key.

It reuses the macOS helpers by path (`macos/d1-profile.py`, `macos/d1-self-to-elf.py`, `macos/mission1.env`), so keep the
`macos/` folder next to `linux/`. Nothing here talks to any service except our servers in hosted mode. Read [TESTING.md](../docs/TESTING.md) first: what
works, what to report and what never to post.

This is a first Linux version written from the project's own sources. The pieces that only a Linux machine can prove are listed
under [What is not proven yet](#what-is-not-proven-yet).

## What you need

- Your own decrypted PS4 dump of Destiny build **56578** (package `01.33`), as in TESTING.md. No game files ship here.
- A Vulkan driver for your GPU (Mesa on AMD and Intel, the vendor driver on NVIDIA). `vulkaninfo` should list your GPU.
- `bash`, `python3`, `openssl`, `curl`, and `nc` (optional: bash's own `/dev/tcp` is used without it). For the lab network
  fallback below, `ip` (iproute2) and `sudo`.
- The emulator, built from the fork's `d1` branch (next section).
- The server programs (see "Server programs"). Hosted play needs only `d1-relay`.
- For hosted play: a tester key (`/tester-key` in our Discord) and the release's `launcher.env`.

## Build the emulator

Build the `d1` branch of [project-tiger-shadps4](https://github.com/p3n1cillin/project-tiger-shadps4). The steps are the fork's
own `documents/building-linux.md` (Clang 23 is the recommended compiler; GCC 14 also builds); this is the short form.

Fedora (KDE or any spin):

```sh
sudo dnf install ninja-build clang git cmake libatomic alsa-lib-devel \
    pipewire-jack-audio-connection-kit-devel openal-soft-devel \
    openssl-devel libevdev-devel libudev-devel libXext-devel \
    libXcursor-devel libXi-devel libXrandr-devel libXScrnSaver-devel \
    vulkan-devel vulkan-validation-layers libpng-devel libuuid-devel
```

Ubuntu and Debian (24.04: the default `clang` is older than the Clang 23 the project uses, so add the LLVM 23 repository
from apt.llvm.org first, as the fork's document describes):

```sh
sudo apt install build-essential clang-23 git cmake libasound2-dev \
    libpulse-dev libopenal-dev libssl-dev zlib1g-dev libedit-dev \
    libudev-dev libevdev-dev libsdl2-dev libjack-dev libsndio-dev \
    libvulkan-dev vulkan-validation-layers libpng-dev
```

Then, for either:

```sh
git clone --recursive --branch d1 https://github.com/p3n1cillin/project-tiger-shadps4.git
cd project-tiger-shadps4
cmake -S . -B build/ -DCMAKE_BUILD_TYPE=Release -DCMAKE_C_COMPILER=clang -DCMAKE_CXX_COMPILER=clang++   # clang-23 and clang++-23 on Ubuntu
cmake --build ./build --parallel
```

Use a Release build: a Debug build is far too slow to play. If the machine freezes while building, drop `--parallel`. The
result is `build/shadps4`; point `D1_EMU` at the `build` folder. The other distributions the fork's document lists (Arch,
openSUSE, Nix, distrobox for immutable systems such as Kinoite or SteamOS) work the same way.

An emulator build from the `d1` branch has the **contained network** this script prefers (see below). **Mouse look on Linux
needs an emulator build that includes the Linux mouse change**; without it use a controller or keyboard.

### Where the emulator keeps its settings

The emulator uses a portable `user/` folder in its working directory when one exists, and otherwise
`${XDG_DATA_HOME:-~/.local/share}/shadPS4` (the fork's `src/common/path_util.cpp`). `d1-linux.sh` starts it from the folder
`D1_EMU` names, so a `user/` folder you create there makes the emulator portable and the script follows it. Run the emulator
once by itself so it writes its `config.json`, then run `config`.

## Server programs

The servers are Rust programs. Build them once (this script never builds anything):

```sh
cd ps4/d1-server && cargo build --release
```

That makes `shadnet-server`, `d1-responder`, `d1-activity-host`, `d1-pkg` and `d1-relay` in `ps4/d1-server/target/release`.
If you have them prebuilt elsewhere, set `D1_SERVER_BIN` to that folder.

## Settings

Environment variables or `${XDG_CONFIG_HOME:-~/.config}/d1reimagined/linux.env` (`KEY=VALUE` lines):

| Key | Meaning |
|---|---|
| `D1_GAME` | the base dump folder (holds `eboot.bin`, `sce_sys`, `packages`) |
| `D1_UPDATE` | the update folder (default: `$D1_GAME-UPDATE`) |
| `D1_SRC` | this repository (or the release folder that holds `tools/` and `ps4/`) |
| `D1_EMU` | the folder holding the built `shadps4` |
| `D1_DATA` | generated files and run folders (default `${XDG_DATA_HOME:-~/.local/share}/D1Reimagined`) |
| `D1_SERVER_BIN` | the server programs, if not `$D1_SRC/ps4/d1-server/target/release` |
| `D1_EMU_BIN` | the emulator program, if not `$D1_EMU/shadps4`: a program or a `.AppImage` (unpacked once into `$D1_DATA/appimage/`) |
| `D1_USE_OWN` | `1`: inside the Linux release zip, keep your own `D1_SRC`, `D1_EMU`, `D1_SERVER_BIN` and `D1_EMU_BIN` (see below) |
| `D1_WIDTH`, `D1_HEIGHT` | render size for `config` (blank is 1920x1080) |
| `D1_FPS`, `D1_FULLSCREEN`, `D1_OVERLAY`, `D1_FPS_FAST_GUARD`, `D1_FPS_FLOOR`, `D1_MOUSE_*`, `D1_KBM_PROMPTS`, `D1_PC_LAYOUT`, `D1_PAD_KEEP_KEYBOARD` | passed on to the emulator when set (what `d1-launcher.py` writes; `D1_LINUX_EMU_ENV` does the same by hand) |
| `D1_FPS60` | `1`: the 60 Hz engine clock client patch instead of the stock 30 Hz one (the launcher's "Frame rate above 30 (experimental)"; the first mission's Breach to Divide transition can crash above 30, issue 662) |
| `D1_LINUX_EMU_ENV` | extra emulator knobs for one run, e.g. `"D1_FPS=30"` |
| `D1_LINUX_NET` | `auto` (default: lab for `run`, contained for `hosted` when the emulator has it), `contained` or `lab`; see below |
| `D1_PLAYER_NAME` | your Guardian's name (3 to 16 letters, digits, `_` or `-`; default `D1Guardian`): `config` and every start put it in `users.json` as the name the emulator signs in with. The launcher passes the name of your account on the project's servers for hosted runs |

## Play on This PC

```sh
./linux/d1-linux.sh prepare          # once: your ELF, the served manifest, the client patch (minutes)
./linux/d1-linux.sh config           # once: turns the local shadNet on in config.json / users.json (backs them up)
./linux/d1-linux.sh run              # Orbit; or: run mission1
```

`run` starts the servers and the activity host, waits for them (a mission's first start can take many minutes while its
schedule is encoded; it prints a line every 10 s), starts the game and stops everything when you close it or press Ctrl-C.
A folder for the run, with every log, is under `$D1_DATA/runs/`. Press X at the title.

`status` shows what is set up. Run it first when something is off.

## Play on our servers

```sh
./linux/d1-linux.sh prepare hosted   # once: writes only the client patch (no ELF or manifest: our servers have their own)
./linux/d1-linux.sh config           # once
./linux/d1-linux.sh hosted           # Orbit; or: hosted mission1 [ACTIVITY], hosted tower
```

`hosted tower` is the Windows launcher's Tower session: on our servers the Tower is Mission 1's own start (the hosted set plays
a short Mission 1, then Activity Rewards, hold CONTINUE, Tower North). The Windows launcher gives the relay `--session tower`
and the same emulator profile as the other sessions (`tools/launcher/Start-D1Session.ps1` `hostedTower`, the relay session is
`-Session`; `Start-D1ContainedBoot.ps1` takes tower as a relay session). The steps file `lab-agr-quick-only-steps.txt` and the
post-game watch belong to local servers (`d1-agr-run.ps1`) and are not used: the hosted servers run their own copy.

Put these in `${XDG_CONFIG_HOME:-~/.config}/d1reimagined/`:

- `tester-key`: your key on one line, `chmod 600`. The script only checks that the file is not empty; it never prints or copies
  the key and hands it to `d1-relay` as the file's path (`--key-file`).
- `launcher.env` (optional): a line `D1_RELAY_URL=...`. Without one, the script asks the project's API for the address with
  your key, as the Windows launcher does (`GET https://d1reimagined.com/api/tester/relay`, the key in a mode 600 header file,
  never on a command line). The script also looks for a `launcher.env` in `D1_SRC` and in the
  folder above `linux/`. You can instead set `D1_LAUNCHER_RELAY_URL` for one run. The script never prints, logs or writes this address. Only `d1-relay`'s own command line
  carries it (as on Windows), and the script takes it, the key and any `D1_RELAY_*` setting out of the environment before the
  emulator starts. `d1-relay`'s own logs in the run folder can name our servers: do not post `relay.log` or `relay.err.log` as
  they are.

How it starts (the same as the Windows boot, `tools/ps4_setup/Start-D1ContainedBoot.ps1 -Hosted`): no local server starts.
`d1-relay client --url ... --key-file ... --install-id ... --release ... --session orbit|mission1|tower` listens on the game's local
ports and carries them to our servers. The script waits for its `ready` line (up to 5 minutes for a cold set) and shows
its exact refusals (`server full`, `unknown key`, a port it could not bind), then starts the emulator on the contained network.
The install id is a UUID made once in `install-id` beside your key. The release is the first line of `RELEASE.txt`
when the folder has one.

On a full set, `hosted` ends with exit code 75: wait a little and start again. An unknown key ends with 76 (the launcher's codes).

## The network: the lab network for This PC, the contained one for hosted

**Decision: hosted play uses the emulator's own contained network when it has one, and then nothing is set up on the system.
This PC (`run`) uses the lab network (`net-up`) unless you opt in to the contained one with `D1_LINUX_NET=contained`, which is
untested.** The emulator (fork `src/core/net/d1_contained.cpp`, `d1_contained.h`) shows the game `10.77.0.2`, reaches the servers
on `127.77.0.2` (all of `127.0.0.0/8` is loopback on Linux, so no alias is needed), resolves only the names in
`tools/ps4_setup/d1-hosts.txt` (no `/etc/hosts` change) and refuses every other destination. With
`D1_NET_LOW_PORT_OFFSET` it moves the game's ports 80 and 443 to 20080 and 20443 on the host, which is why no root, no
`socat` and no `sysctl` are needed. The Windows boot already does this for hosted play and under Wine/Proton
(`Start-D1ContainedBoot.ps1`: the contained network, `Get-D1LowPortOffset` = 20000) and refuses the lab network there.

The script reads the emulator's binary for `D1_NET_CONTAINED` and `D1_NET_LOW_PORT_OFFSET` and chooses:

| Emulator | Network | Needs root |
|---|---|---|
| has both | contained, 80/443 at +20000 | no |
| has `D1_NET_CONTAINED` only | contained, ports 80 and 443 as they are | `net-up ports` once |
| neither (an older build) | the lab network: `10.77.0.2` on `lo` and `/etc/hosts` redirects | `net-up` once |

That table is `hosted` with `auto`. `run` with `auto` always takes the last row (the lab network, `net-up` first; it stops with
that hint when `net-up` has not been run), because the contained network for local servers is **untested**: the Windows boot
uses it for hosted play only (`Start-D1ContainedBoot.ps1:315`), it refuses This PC under Wine without the lab network (`Start-D1ContainedBoot.ps1:328-331`), and macOS uses the lab network too.
`D1_LINUX_NET=contained` opts `run` in to the first two rows; `D1_LINUX_NET=lab` forces the last row for `hosted` too.

### `net-up` and `net-down` (the lab network)

```sh
./linux/d1-linux.sh net-up           # sudo: the lab address on lo, the hosts redirects, ports below 1024
./linux/d1-linux.sh net-down         # puts it all back
```

`net-up` adds `10.77.0.2/32` to `lo` (`ip addr add`, checked with `ip -4 addr show dev lo`), adds a marked block to
`/etc/hosts` (a backup `/etc/hosts.d1-backup-*` is made each time; `resolvectl flush-caches` runs when it exists) and sets
`net.ipv4.ip_unprivileged_port_start=80`, remembering the old value for `net-down`.

**Ports 80 and 443: the sysctl, not root relays.** Ports below 1024 need either root or that sysctl. The script uses the
sysctl: one command at `net-up`, nothing running as root while you play, no `socat` to install, no leftover root process after a
crash, and a reboot undoes it anyway (the Windows boot's own hint for Wine is the same sysctl). The cost is that, until
`net-down` or a reboot, any local program may bind ports 80 to 1023: on a single-user machine that is the lesser trade. If you
would rather not change it, build the emulator from the `d1` branch and use the contained network; or run your own root
`socat` relays from 80/443 to other ports, which this script does not do.

## Other commands

- `perfcheck`, from a second terminal while the game runs: GPU lines, busiest threads and where the time goes. It needs `perf`
  (Fedora `sudo dnf install perf`; Ubuntu `sudo apt install linux-tools-generic`) and may need
  `sudo sysctl kernel.perf_event_paranoid=1`.
- `D1_LINUX_EMU_ENV="D1_FPS=30"` sets emulator knobs for a run. Your own Vulkan driver choice (`VK_DRIVER_FILES`) is yours to
  set in the environment.

## The Linux release zip

A Linux release zip is the normal release with the Windows-only parts swapped for Linux ones (`linux/LINUX-RELEASE.md`): the
emulator is `bin/linux/shadPS4.AppImage` and the servers are in `bin/linux/servers/`. When `linux/` sits next to a
`RELEASE.txt` and a `bin/linux/` folder, `d1-linux.sh` uses those and needs only `D1_GAME`; `D1_USE_OWN=1` keeps your own settings
instead. `d1-launcher.py`, a Qt window laid out like the Windows launcher, runs the same commands. The home screen has the Play card ("Automatic": A Guardian Rises
then the Tower until the first story has been through, then Orbit; the marker is `~/.config/d1reimagined/first-playthrough.txt`, an ISO date written when
the emulator log shows the Tower), the "What works now" card (`tools/launcher/what-works.txt` of the release) and a row of buttons: **Options**, **Setup**
(with how many checks pass), **Copy report** (keys and addresses removed), **Send report...**, **Items (This PC)**, **Missions & strikes**, **Known issues** and
**Diagnostics** (pick a run, open its folder, clean up, check for updates). The gear opens Options too. Enter plays from the home screen.

- **Send report...** sends a bug report to the project, only after you press **Send**, the way the Windows launcher does
  (`POST https://d1reimagined.com/api/reports`, a JSON `meta` part and one zip). The dialog has a box for what happened, an optional contact,
  the run to include (default: the newest), the list of files, **Open the zip** to look at exactly what goes out, and the notice that logs can
  contain details about the PC. The zip holds only `report.txt`, `system.txt` and the run's `emulator.log` and server logs (an allow-list,
  at most 25 MB: the largest logs are left out first and `report.txt` says so). Tester keys, `wss://` addresses, install ids, the home folder,
  the user name, the PC name and the Guardian name are removed from every text, including the description. The meta carries the release and
  emulator commit, OS, CPU, RAM, GPU (from the emulator log), the time, your text and contact, and an install id: a random UUID made once in
  `~/.local/share/d1reimagined/install-id.txt`. The key is never sent and no Authorization header is used. When the server cannot be reached
  the dialog offers to keep the report in `~/.local/share/d1reimagined/pending-reports/`; the next start tries again (3 tries in all) and says
  when one was sent. `D1_REPORT_API` points the launcher at a test server (plain http only to 127.0.0.1 or localhost).
- **Updates** (release folders only): at start the launcher asks `https://d1reimagined.com/api/releases/latest` whether a newer release
  exists and shows **Update to X.Y.Z** in the top bar. The button asks first, then downloads `ProjectTiger-linux-X.Y.Z.zip`, checks its
  SHA-256 against `SHA256SUMS-linux.txt` (and the digest the release lists, if any), unpacks it into `.update/`, checks every file against the
  release's own `SHA256SUMS.txt`, and swaps the files in one by one, keeping each old file in `.update/backup-X.Y.Z/`. If a step fails, or the
  launcher is cut off, the files are put back (at the next start for a cut-off). Never written: `bin/linux/user/`, `linux.env`,
  `tester-key.txt`, `config.json`, `paths.json`, `launcher.env`; files the new release does not have are left alone. Paths outside the release,
  symlinks and a zip that holds another version than announced are refused. The launcher restarts when it is done; an update is not offered
  while the game or the item manager runs. **Check for updates** (Diagnostics) asks on demand; Advanced has "Don't look for updates at start"
  (`D1_NO_UPDATE_CHECK=1`, also read from the environment). `D1_UPDATE_API` points at a test server. A release whose Linux zip is not attached yet
  is not offered. The unpacked emulator of the old AppImage (`$D1_DATA/appimage/<size-time>/`) is deleted after an update.

- **Options** (Display, Controls, Servers, Advanced) writes `~/.config/d1reimagined/linux.env`. Display: render size, window mode, frame rate target,
  Keep game speed with its lowest frame rate, the frame counter, the 60 Hz option and the **F10 test teleport** (testing only: a Teleport forward
  button in the game's F10 panel, for getting past stuck doors while testing missions; it sets `D1_TELEPORT=1`). Controls: the PC layout, keyboard prompts, invert Y and the mouse
  sensitivities. Servers: Our servers or This PC, where Play starts (Automatic, Orbit, Mission 1, Tower), the tester key, your Guardian name and
  **Start over as a new Guardian** (removes the marker). Advanced: the game and update folders and the developer options. There is no key-binding page on
  Linux yet.
- **Setup** has the game folder, the tester key and the checks (tools, folders, servers, game files, network, emulator settings, ports, key), each
  with a Run button, and **Set up everything**.
- On the project's servers Play first asks for your account: the Guardian name other players see (and "Start fresh" or "Jump in" the first time), as the
  Windows launcher does; Options > Servers > Change name... changes it.
- **Missions & strikes** (our servers only; experimental) lists the story missions, strikes and raids of `tools/launcher/activities.tsv` and plays the
  chosen one: `d1-linux.sh hosted mission1 INDEX`. It does not touch the first-story marker.
- **Items (This PC)** (This PC servers only) starts `tools/item_manager/item_manager.py` with the launcher's own `python3` (the tool needs nothing else)
  and opens its page, `http://127.0.0.1:8777`, in your browser: look at and change what your Guardian carries while the game runs (`d1-linux.sh
  items-env` tells it where this script's runs and the game's data are). The first start downloads the item names. It ends when the launcher closes.

An AppImage is unpacked once and started through its own `AppRun`, which execs the emulator, so closing the game or pressing
Ctrl-C ends the emulator itself. A Linux emulator is built against the glibc of the machine that built it: use the AppImage
from the project's CI, not one built on a rolling distribution, or it may refuse to start on older systems.

## What is not proven yet

Written from the project's sources and checked only statically (`bash -n`, and `status` on a machine with nothing set up).
Not yet run on a Linux desktop by us: `prepare`, `config`, `run` and `hosted` with the contained network, the lab-network
fallback, and `perfcheck`. If you are the first to run one, say so in your report with the output of `status`, the emulator's
commit, your distribution and GPU, and the run folder's `emulator.log` with game material removed.

## Undo

`net-down` (if you used `net-up`). The files the script wrote are in `$D1_DATA`; `config` left backups beside `config.json`
and `users.json` (`*.d1-backup-*`). Your dump was never changed.
