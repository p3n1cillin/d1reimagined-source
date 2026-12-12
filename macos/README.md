<!-- SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# Project Tiger on macOS (Apple Silicon)

## Tester release zip (start here)

`ProjectTiger-macos-<version>.zip` carries the emulator, the servers and this runner, so nothing needs building.

- A Mac with **Apple Silicon** (M1 or later) and **macOS 14 or later**. The emulator is an x86_64 program that runs through Rosetta 2
  (the starter offers to install it; or `softwareupdate --install-rosetta --agree-to-license`).
- Your own decrypted PS4 dump of Destiny build **56578** (package `01.33`). No game files ship in the zip.
- For hosted play: your tester key (`/tester-key` in our Discord).

1. Unzip it, open Terminal and clear macOS's download mark once: `xattr -dr com.apple.quarantine <the unzipped folder>`.
   The programs are not signed, so without this Gatekeeper refuses to open them. (Or right-click `Play-macOS.command` > Open, then confirm.)
2. Double-click `Play-macOS.command`. Choose **4) First-time setup** once: it asks for the game folder and the tester key, writes the client
   patch and sets the emulator up. It uses `sudo` for the network aliases (once per boot of the Mac).
3. Choose **1) Play on our servers** (hosted play on the VPS). The key stays in `~/.config/d1reimagined/tester-key`, mode 600; it is never printed.

Local play (the servers run on your Mac, no VPS) is `macos/d1-mac.sh prepare`, `net-up`, `config`, then `run`, as described below; the
release already points `d1-mac.sh` at `bin/macos/` (set `D1_USE_OWN=1` to use your own build instead). Maintainers: [MACOS-RELEASE.md](MACOS-RELEASE.md).

The rest of this file is the runner's own reference.

Local/contained runner and setup helper (`d1-mac.sh`) for macOS Apple Silicon running the x86_64 `shadPS4` fork build under Rosetta alongside native macOS builds of the D1 servers.

## Prerequisites

- Your own decrypted PS4 dump of Destiny build **56578** (package `01.33`). No game files ship here.
- Built server binaries in `$D1_SRC/ps4/d1-server/target/release` (`d1-responder`, `shadnet-server`, `d1-activity-host`, `d1-pkg`, `d1-oracle`).
- Built emulator (`shadps4`, branch `d1`) at `$D1_EMU`.
- `socat` for loopback ports `80`/`443` relays (`brew install socat`) and an x86_64/universal Vulkan ICD (such as the LunarG MoltenVK SDK) when using `D1_MAC_VK_ICD`.
- For controllers: add **Terminal** under **System Settings -> Privacy & Security -> Input Monitoring** and restart Terminal.

## Configuration and Usage

Settings can come from the environment or `~/.config/d1reimagined/mac.env` (`KEY=VALUE`):
- `D1_GAME`: path to base dump folder (`eboot.bin`, `sce_sys`, `packages`)
- `D1_UPDATE`: update dump folder (defaults to `${D1_GAME}-UPDATE`)
- `D1_SRC`: path to `project-tiger-source` checkout
- `D1_EMU`: folder holding built `shadps4`
- `D1_DATA`: output folder for generated files and run folders (defaults to `~/Library/Application Support/D1Reimagined`)

Run order:
1. `./macos/d1-mac.sh prepare` — unwraps `eboot.bin` (`d1-self-to-elf.py`), builds `manifest-56578.bin`, and writes the Orbit patch XML.
2. `./macos/d1-mac.sh net-up` — adds `10.77.0.2` loopback alias and hosts redirects (`sudo`, once per boot).
3. `./macos/d1-mac.sh config` — backs up and configures `config.json` and `users.json` for local `shadNet`.
4. `./macos/d1-mac.sh run [orbit|mission1|PROFILE]` — resolves the profile (`d1-profile.py`), starts servers/relays, and launches `shadps4`. (`mission1.env` mirrors `tools/launcher/Start-D1Session.ps1` + `tools/ps4_setup/d1-agr-run.ps1`.)

## Play on Our servers

The game plays on our servers (the VPS) through `d1-relay` and your tester key. Nothing runs locally except `d1-relay` and the emulator, and nothing talks to any service except our servers. It needs only `d1-relay` from the server programs (`cd $D1_SRC/ps4/d1-server && cargo build --release`, natively on the Mac) and the emulator.

```sh
./macos/d1-mac.sh prepare hosted   # once: writes only the client patch (no ELF or manifest: our servers have their own)
./macos/d1-mac.sh net-up           # sudo, once per boot of the Mac
./macos/d1-mac.sh config           # once: backs up and sets config.json / users.json
./macos/d1-mac.sh hosted           # Orbit; or: hosted mission1 [ACTIVITY], hosted tower
```

`hosted tower` plays a short Mission 1, then Activity Rewards, hold CONTINUE, Tower North, as on Linux and in the Windows launcher. `hosted mission1 ACTIVITY` asks for a 56578 activity index (1 to 65535, `tools/launcher/activities.tsv`).

Put these in `~/.config/d1reimagined/`:

- `tester-key`: your key on one line, `chmod 600` (get one with `/tester-key` in our Discord). The script only checks that the file is not empty; it never prints or copies the key and hands `d1-relay` the file's path (`--key-file`).
- `launcher.env` (optional): a line `D1_RELAY_URL=...`. Without one the script asks the project's API for the address with your key, as the Windows launcher does (`GET https://d1reimagined.com/api/tester/relay`, the key in a mode 600 header file, never on a command line). It also looks for a `launcher.env` in `D1_SRC` and in the folder above `macos/`. `D1_LAUNCHER_RELAY_URL` sets it for one run. The script never prints, logs or writes the address, switches xtrace off, and takes it, the key and any `D1_RELAY_*` setting out of the environment before the emulator starts. `d1-relay`'s own logs in the run folder can name our servers: do not post `relay.log` or `relay.err.log` as they are.
- `D1_PLAYER_NAME` (in `mac.env` or the environment): the Guardian name the emulator signs in as (3 to 16 letters, digits, `_` or `-`; default `D1Guardian`), set in `users.json` at `config` and at every hosted start.

On macOS `lo0` carries only `127.0.0.1`; Linux routes all of `127.0.0.0/8`. `net-up` therefore adds two aliases: `10.77.0.2` (what the game sees) and `127.77.0.2` (the host side of the emulator's contained network), and `hosted` stops with a message naming `d1-mac.sh net-up` when the one it needs is missing (binding an address that is not on `lo0` fails with `EADDRNOTAVAIL`).

The Windows build under CrossOver (Wine) on a Mac needs the same alias for Our servers, and its boot stops early with a message saying so. In macOS Terminal (outside CrossOver) run once `sudo ifconfig lo0 alias 127.77.0.2 up`, then start again; repeat after each restart of the Mac. (`d1-mac.sh net-up` also adds it.)

Which network `hosted` uses is `D1_MAC_NET` (`auto`, `contained`, `lab`):

| Emulator | Network | Ports 80 and 443 |
|---|---|---|
| has `D1_NET_CONTAINED` and `D1_NET_LOW_PORT_OFFSET` | contained (`127.77.0.2`) | the emulator uses 20080 / 20443: no root |
| has `D1_NET_CONTAINED` only | contained | root `socat` relays (`brew install socat`; asks for `sudo` at the start) |
| neither (an older build) | the lab network (`10.77.0.2` and the hosts redirects of `net-up`) | root `socat` relays |

`d1-relay` always listens for the guest's ports 80 and 443 at 20080 and 20443 (`--low-port-offset 20000`: macOS lets only root bind a specific address below 1024) and for the loopback only on the shadNet ports 31313 and 31315 (`--loop-ports`). `status` shows the network, the key and whether the relay is built, never the address.

On a full set `hosted` exits with 75 (wait and start again); an unknown key exits with 76. Press X at the title. Closing the game or Ctrl-C stops the relay and the root relays.

Not yet proven on a Mac: all of the above was written from the Linux runner and the relay's own sources and checked offline only (`tests/test_macos_tools.py`). The contained network on macOS and the `socat` path have not been run.
