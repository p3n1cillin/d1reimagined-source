<!-- SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# Project Tiger on macOS (Apple Silicon)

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
