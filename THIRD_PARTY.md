# Third-party research tools

The native-settings investigation used locally installed copies of these projects to inspect
the user's owned content. Their tools, extracted outputs and game material are not redistributed
in this repository. The settings generator is project code derived from the native layout.

- [tiger-pkg](https://github.com/v4nguard/tiger-pkg): package inspection and extraction.
- [Blam Network tiger](https://github.com/Blam-Network/tiger): package-format reference. Its MIT
  `packages/rsat` codec was an independent cross-check of our RSAT primitives
  ([notes/rsat-blam-crosscheck.md](notes/rsat-blam-crosscheck.md)). The native codec
  `ps4/d1-server/crates/d1-rsat` adapts no code from it: it is written from the owned eboot's own
  descriptors and walkers, and tested against `d1-oracle`.
  Its MIT gibbon character/unlock schemas also informed the creation-default field investigation
  (`d1-new-guardian-defaults.py`); the 176-byte 56578 records and source digests are checked against
  owned content. Extraction reuses the existing oracle and tag-array reader; no gibbon code is copied.
- [quicktag](https://github.com/v4nguard/quicktag): tag-format research reference.
- [Ghidra](https://github.com/NationalSecurityAgency/ghidra) (Apache-2.0), run headless on a
  [Temurin](https://adoptium.net/) JDK 25: decompiling the owned eboot (`tools/ps4_setup/d1-ghidra.ps1`);
  its project, which holds the game's code, stays outside the repository.
- [Destiny Item Manager](https://github.com/DestinyItemManager)'s archive of Bungie's final D1 API
  manifest: a local input to `tools/ps4_setup/d1-progression-tables.py`. The manifest is Bungie's
  data and is not committed; only the derived XP, rank, reset and refund tables in
  `ps4/fixtures/56578/progression/` are, each citing its definition. It is also the local input to
  `tools/ps4_setup/d1-social-tables.py`, whose derived vendor, item, bounty, engram and activity
  tables are in `ps4/d1-server/crates/d1-responder/data/social/`. The same archive feeds
  `tools/rewards_tables/gen_rewards_tables.py`, whose derived tables (item tiers and buckets,
  progressions, talent grids, activity rewards, records, objectives) are in
  `ps4/d1-server/crates/d1-responder/src/rewards/tables/`, each citing its input's SHA-256.
- [DestinyDevs BungieNetPlatform](https://github.com/DestinyDevs/BungieNetPlatform) (MIT): the D1 API
  enumerations the social services' statuses and rules follow (`VendorItemStatus`,
  `TransferStatuses`, `EquipFailureReason`, `DestinyVendorItemRefundPolicy`,
  `DestinyUnlockFlagOperator`). Nothing is copied from it.
- [nruble/cryptarch-guide](https://github.com/nruble/cryptarch-guide) (GPL-3.0): its copy of
  Bungie's Grimoire definitions (the Grimoire card points and stat ranks), and its community-collated
  engram contents and per-activity Legendary Mark limits, read locally by
  `tools/rewards_tables/gen_rewards_tables.py`. Only hashes and numbers are kept, in
  `grimoire.tsv`, `engram_pools.tsv` and `mark_limits.tsv`; the latter two are labelled as
  community stand-ins. None of the guide's text is copied.

## The mission-script sidecar (`tools/script-host/`)

- [BullShcript](https://github.com/Blam-Network/tiger/tree/main/packages/bullshcript) (MIT, Blam
  Network; `"license": "MIT"` in its `package.json`), the BungieScript compiler and VM by Codie.
  The sidecar imports a local, built checkout in place (`D1_TIGER_DIR` or `D1_BULLSHCRIPT_DIR`;
  checked at tiger `82c57cb`). None of its code is copied into this repository. The sidecar's
  native-type to row-type table was derived from BullShcript's MIT TU0 test tables, and its
  command-script order names from BullShcript's `command_script.ts`.
- [Fukugen Daihon](https://github.com/Blam-Network/tiger/tree/main/packages/fukugen-daihon)
  (Blam Network; **no licence**): the restored mission scripts the sidecar runs, read from a
  local checkout through `D1_SCRIPTS_DIR` under the owner's exception in
  `ps4/design/licensing.md` (rule 2). Never copied, quoted or redistributed here; the repository
  holds only activity names and counts derived from running them, and, for a few steps in two
  generated worlds (`act_venus_m01_engineering`, `act_cosmo_m1_dome_a`), the order and timing
  values its scripts give (from one retail capture), reproduced in our own code and words.

## Activity framework sources (strikes, raids, arenas, the Crucible)

`d1-activity-host`'s `encounter_framework.rs`, `pvp.rs` and the data under
`ps4/fixtures/56578/activities/` (notes/ps4-56578-strikes-raids-crucible-2026-11-05.md) drew on:

- [BullShcript](https://github.com/Blam-Network/tiger/tree/main/packages/bullshcript) (MIT, Blam
  Network): the scoreboard row's semantics (`scoreboard_natives.ts`, `state/items.ts`), reimplemented
  in Rust in `pvp.rs`, and the hard-wipe rules (`LANGUAGE.md`). No code was copied.
- Fukugen Daihon (Blam Network's restored 56578 mission scripts; no licence): read locally only.
  The definitions carry identifiers from it (activity, bundle and phase names, regions,
  `@hard_wipe` flags), never script text.
- [The Cryptarch guide](https://github.com/nruble/cryptarch-guide) (GPL-3.0): its raid loot tables
  (encounter titles and item hashes), labelled `community` wherever used.
- Bungie's Destiny 1 manifest, as [DIM](https://github.com/DestinyItemManager/DIM) distributes it,
  and the mobile world database: a local input to `tools/ps4_setup/d1-activities-export.py`.

## The one-click launcher (`tools/launcher/`)

`Destiny.exe` is adapted from the launcher of **Platinum Banner**, by
[xpbeats00-sudo](https://github.com/xpbeats00-sudo): an add-on to this project. The
window, job object, game-window watch, Settings window, key-binding writer, JSON reader and the
PowerShell session logic come from it (`SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner)` in
each file). Its parts derived from Project Tiger are GPL-2.0-or-later, and so is the adaptation. What it dropped:
its own copy of the lab's start-up, its hosts-file check and its administrator helper scripts; the contained boot
and the documented lab network setup do that work here. Platinum Banner's other source (its native-port
experiments and emulator patches) is not part of this repository.

### Bundled in the tester release (`bin/pwsh/`)

- [PowerShell](https://github.com/PowerShell/PowerShell) 7.7.0 (MIT, Microsoft Corporation): the official portable
  `PowerShell-7.7.0-win-x64.zip` from the project's releases page, unmodified, so testers need not install PowerShell 7.
  Its SHA-256 is pinned in `tools/release/New-TesterRelease.ps1` (taken from that release's `hashes.sha256`:
  `7c74e03b20a75b59715847439d046a6214b1863ee79b187872980f139bb4a05f`). The zip is not in this repository: the release
  builder is given it and refuses any other file. `bin/pwsh/LICENSE.txt` and `bin/pwsh/ThirdPartyNotices.txt` from
  that zip ship beside it, and `RELEASE.txt` names the version, licence and source.

### Bundled in the tester release (`bin/python/`)

- [Python](https://www.python.org/) 3.14.11 (Python Software Foundation License): the official Windows embeddable
  package `python-3.14.11-embed-amd64.zip` from python.org, unmodified, so testers need not install Python. It runs
  only `tools/item_manager` (the launcher's "Items (This PC)" button); the tool uses the standard library alone.
  python.org publishes sigstore files for the package, not a SHA-256: the pinned SHA-256 in
  `tools/release/New-TesterRelease.ps1` (`52b9775fe08eb7344068fb2ea161482cd78fdccbbe921603271cd60aaaec5964`) is of the
  file downloaded from `https://www.python.org/ftp/python/3.14.11/`, and its `python.exe` carries a valid Python
  Software Foundation Authenticode signature. The zip is not in this repository: the release builder is given it and
  refuses any other file. `bin/python/LICENSE.txt` from that zip ships beside it, and `RELEASE.txt` names the version,
  licence and source.

### Downloaded by the item manager at runtime (never shipped)

- [Destiny Item Manager](https://github.com/DestinyItemManager/DIM) (MIT), its archive of Bungie's final Destiny 1
  manifest (`src/data/d1/manifests/d1-manifest-base.json.gz` and `d1-manifest-strings-en.json.gz`, from a pinned DIM
  commit): on first start `tools/item_manager/manifest_fetch.py` downloads these two files, checks their pinned
  SHA-256, and keeps them in the tester's own data folder (`%LOCALAPPDATA%/d1reimagined/item-manager/manifest`) so the
  page can show item names, descriptions and icon filenames. The data is Bungie's, DIM's code is MIT: neither is
  copied into this repository or a release; they are fetched on the tester's PC only.
- Item icons come from Bungie's public site (`www.bungie.net/common/destiny_content/icons/`), one at a time when the
  page first shows an item, and are cached in the same data folder. Never shipped.

### What the launcher's window is drawn with (`tools/launcher/third_party/`)

Vendored, unmodified, with their licences beside them; they are compiled or embedded into `Destiny.exe`.
The default build downloads nothing else at build time. The opt-in WebView2 UI has the additional pinned
build dependencies described below.

- [Dear ImGui](https://github.com/ocornut/imgui) 1.93.1 (MIT, Omar Cornut and contributors): the core
  (`imgui*.cpp`, `imgui*.h`, `imstb_*.h`) and the Win32 and Direct3D 11 backends, in
  `tools/launcher/third_party/imgui/` (licence: `LICENSE.txt` there). Release tag `v1.93.1`; the source archive
  `https://github.com/ocornut/imgui/archive/refs/tags/v1.93.1.zip`, downloaded 4 December 2026, has SHA-256
  `46995be2b3185c6132491673635945b0b18b22a4d28f31ef0e6f331ac165a267`. Only the files the launcher builds were
  copied (no demo, examples, docs or other backends). `ui_gfx.cpp`'s device set-up follows ImGui's own
  `example_win32_directx11`.
- [Inter](https://github.com/rsms/inter) 4.1 (SIL Open Font License 1.1, The Inter Project Authors): Regular,
  Medium and SemiBold TTFs, `tools/launcher/third_party/fonts/inter/` with its `OFL.txt`. Release archive
  `Inter-4.1.zip` SHA-256 `9883fdd4a49d4fb66bd8177ba6625ef9a64aa45899767dde3d36aa425756b11e`.
- [Space Grotesk](https://github.com/floriankarsten/space-grotesk) 2.0.0 (SIL Open Font License 1.1, The Space
  Grotesk Project Authors): the Bold static TTF, `tools/launcher/third_party/fonts/space-grotesk/` with its
  `OFL.txt`. Release archive `SpaceGrotesk-2.0.0.zip` SHA-256
  `53b415577d4139248555300710bea0d268c7a5be67b93de53b716a9736cabffd`. The release ships no SemiBold static
  file, so the 600-weight titles use Bold.

The fonts are embedded in `Destiny.exe` as resources (`src/destiny.rc`), so a tester release is still the one exe.

### Opt-in WebView2 UI (`tools/launcher/ui/`)

`build.ps1 -WebViewUi` runs `npm ci`, which downloads the exact direct and transitive dependency versions
pinned in `tools/launcher/ui/package-lock.json`. React, React DOM, Tailwind CSS, PostCSS, Autoprefixer,
Radix UI, `clsx`, `tailwind-merge` and the other UI dependencies are MIT except where noted below;
`class-variance-authority` is Apache-2.0. TypeScript, Vite, Vitest and their plugins are
build/test tools only. `tools/launcher/DESIGN-WEBVIEW2-UI.md` lists the dependency roles and licences.

- [shadcn/ui](https://ui.shadcn.com/) (MIT, copyright 2023 shadcn): the component templates copied or
  adapted under `tools/launcher/ui/src/components/ui/`; their MIT notice is in `LICENSE` beside them, and
  each of those files is marked `SPDX-License-Identifier: MIT`.
- [Radix UI Progress](https://www.radix-ui.com/primitives/docs/components/progress) 1.1.7 (MIT,
  copyright 2022 WorkOS): the progress primitive used by the Update screen.

Unless `D1L_WEBVIEW2_SDK` or `-WebView2Sdk` supplies an existing package, the same opt-in build downloads
[Microsoft.Web.WebView2](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3537.50) 1.0.3537.50
(BSD 3-clause, copyright Microsoft Corporation) into the ignored `tools/launcher/.generated/` directory.
Its headers and static loader are used to host the UI; its `LICENSE.txt` is in that downloaded package.
The WebView2 Evergreen Runtime is supplied by Windows, not downloaded by this build.

Each upstream project retains its own licence. Consult that project's licence before copying
or redistributing its implementation; these links do not grant additional rights.
