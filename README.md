# Project Tiger

**The original Destiny (2014), running on PC, where it was never released.** An independent, open-source preservation project running Destiny 1's final PS4 version on PC through the shadPS4 emulator, against its own rebuilt services, one mission step at a time, with every step shown in public Dev Blogs and videos.

[![A Guardian Rises progress](https://img.shields.io/endpoint?url=https%3A%2F%2Fd1reimagined.com%2Fbadge%2Fmission.json)](https://d1reimagined.com/progress?ref=github)
[![Latest Dev Blog](https://img.shields.io/endpoint?url=https%3A%2F%2Fd1reimagined.com%2Fbadge%2Flatest.json)](https://d1reimagined.com/latest?ref=github)
[![Newest Short](https://img.shields.io/endpoint?url=https%3A%2F%2Fd1reimagined.com%2Fbadge%2Fshort.json)](https://d1reimagined.com/latest/short)
[![From the lab](https://img.shields.io/endpoint?url=https%3A%2F%2Fd1reimagined.com%2Fbadge%2Flab.json)](https://d1reimagined.com/progress?ref=github)
[![YouTube](https://img.shields.io/endpoint?url=https%3A%2F%2Fd1reimagined.com%2Fbadge%2Fyoutube.json)](https://www.youtube.com/@d1reimagined?sub_confirmation=1)
[![Discord](https://img.shields.io/endpoint?url=https%3A%2F%2Fd1reimagined.com%2Fbadge%2Fdiscord.json)](https://d1reimagined.com/discord?ref=github)
[![CI](https://github.com/p3n1cillin/project-tiger-source/actions/workflows/ci.yml/badge.svg)](https://github.com/p3n1cillin/project-tiger-source/actions/workflows/ci.yml)
[![Good first issues](https://img.shields.io/github/issues/p3n1cillin/project-tiger-source/good%20first%20issue?label=good%20first%20issues)](https://github.com/p3n1cillin/project-tiger-source/labels/good%20first%20issue)

[![The latest Dev Blog](https://d1reimagined.com/latest/thumbnail)](https://d1reimagined.com/latest?ref=github)

**Watch** the [newest Short](https://d1reimagined.com/latest/short) and the [Dev Blog videos](https://www.youtube.com/@d1reimagined) · **Read** the [latest Dev Blog](https://d1reimagined.com/latest?ref=github) · **Follow** the [first mission, step by step](https://d1reimagined.com/progress?ref=github) · **Talk** on the [Discord](https://d1reimagined.com/discord?ref=github)

Experimental, independent Destiny 1 preservation research and original local service implementation. **The complete game is not playable.** This consolidated repository includes local service stand-ins, protocol experiments, mission rules, diagnostic tools, scoped emulator patches and regression tests.

**Built on other people's work.** Most of the PS4 work comes from **aknumbers'** [Destiny 1 Preservation Project](https://gitlab.com/aknumbers), and the game runs on the [shadPS4](https://github.com/shadps4-emu/shadPS4) emulator. Everyone whose work this project uses is credited in [CREDITS.md](CREDITS.md).

## Progress to 100%

Every Destiny 1 activity and system has a state in the [coverage register](ps4/status/coverage.tsv):
works in game, partial, offline only, stub or missing. "Partial" includes whole runs where a lab assist
stood in for the player. The charts are generated from the register; [PROGRESS.md](docs/PROGRESS.md)
has all of them with their tables, by activity kind, by system and over time.

[![Progress to 100%: activities and systems by state](docs/progress/overall.svg)](docs/PROGRESS.md)

[![Block map: one square per activity, coloured by state](docs/progress/block-map.svg)](docs/PROGRESS.md)

## Get involved

- **Star the repository:** it costs nothing, and stars are how other Destiny players find the project on GitHub.
- **Everyone is welcome:** anyone who wants to help, including people with their own D1 projects. We'd rather build it together; see [working from a fork or your own project](CONTRIBUTING.md#already-working-in-a-fork-or-your-own-project).
- **Already changed something in a fork?** Open a pull request, even a rough draft: see [sending work from a fork](CONTRIBUTING.md#already-working-in-a-fork-or-your-own-project). New here? [Getting started](docs/GETTING-STARTED.md) takes about 15 minutes.
- **Pick up a task:** [good first issues](https://github.com/p3n1cillin/project-tiger-source/labels/good%20first%20issue) and [help wanted](https://github.com/p3n1cillin/project-tiger-source/labels/help%20wanted). Many need no game files at all, including research, documentation, tests and CI.
- **Follow progress:** [Dev Blogs](https://d1reimagined.com/devblogs), and #dev-updates on the [Discord](https://d1reimagined.com/discord). To hear about each milestone here, choose **Watch → Custom → Releases**: every milestone gets a [release](https://github.com/p3n1cillin/project-tiger-source/releases) with its Dev Blog and video.
- **Ask first:** the Discord help and ideas forums are the place for questions and early ideas. Issues are for confirmed problems and planned work.
- **Testing:** want to try a tester release with your own game dump? [docs/TESTING.md](docs/TESTING.md) is the guide and the report template. Another region? [docs/REGIONS.md](docs/REGIONS.md) says how to send us your dump's build id.
- **Emulator:** the project's shadPS4 build is [project-tiger-shadps4](https://github.com/p3n1cillin/project-tiger-shadps4) (branch `d1`).

## Scope

The active target is **PlayStation 4 CUSA00219 version 01.33** (internal build 56578, the final PS4 patch) with [the project's shadPS4 build](https://github.com/p3n1cillin/project-tiger-shadps4).
Earlier work pinned 01.29; its addresses are kept as a reference for locating the same code in 01.33.
The [PS4 source tree](ps4/README.md) now includes the Rust services, protocol
libraries, diagnostic tools, canonical harness and generators from aknumbers'
[Destiny 1 Preservation Project](CREDITS.md#aknumbers-the-destiny-1-preservation-project), with the latest preparation and content-reader fixes.
The retained PlayStation 3 implementation targets version 01.24 with RPCS3.
See [current results and contribution priorities](docs/STATUS.md), [the roadmap](ps4/status/ROADMAP.md)
and [the full-game coverage register](docs/COVERAGE.md), which gives every activity a state. Where it
stands in December 2026, from lab runs on build 56578:

- **A Guardian Rises:** each part has run in game, from the Cosmodrome through The Breach, the Divide
  and Dock 13 to its own completion, the rewards screen and △ CONTINUE. The Breach's Fallen come on the
  mission script's own triggers ([Breach notes](notes/ps4-56578-breach-sequences-2026-10-31.md)). The
  reveal cinematic then hands over to a populated Tower North
  ([reveal notes](notes/ps4-56578-reveal-tower-2026-11-08.md)). No single run has yet played it from
  start to completion: the hangar fight needs a person.
- **New Guardians:** a Titan, a Hunter or a Warlock can be created and starts the mission in its class's
  starter gear ([character creation notes](notes/ps4-56578-character-creation-2026-11-07.md)).
- **Missions, strikes and raids from their scripts:** the server's script host runs each activity's
  mission scripts. Eighteen story missions, eight strikes and all four raids (Crota's End, Wrath of the
  Machine, King's Fall, Vault of Glass) have run whole, from their first phase to the rewards screen and
  CONTINUE
  ([whole runs](notes/ps4-56578-whole-runs-2026-12-05.md)). In these runs a lab assist stands in for the
  player in each encounter: nobody has played them by hand.
- **Vendors and gear:** a purchase is applied end to end and equipping works
  ([purchase notes](notes/ps4-56578-vendor-purchase-2026-10-30.md),
  [equip notes](notes/ps4-56578-equip-2026-11-01.md)). Dismantling removes the item in game; its
  yields, from live captures, are unit-tested only ([dismantle notes](notes/ps4-56578-dismantle-2026-11-02.md)).
  Selling and marks prices are open.
- **Still open:** native stability (a few activities still crash in world, among them the strike The
  Undying Mind), progression (XP and Light), the Crucible and multiplayer. The runs use a high-level
  lab Guardian and skip some cutscenes.

This is a research repository, not a ready-to-play installer. The `data/` directory contains material derived from the historical PS3 research snapshot: schemas, logs, update diffs and a checksum manifest. Game packages, executables, firmware, third-party runtimes, account databases, private keys and current runtime captures are not included; supply your own authorised copies and check them against `data/SHA256SUMS.txt`. Use only inputs you are authorised to use. No public service, console, account or third-party system is a testing target.

## Layout

| Directory | Contents |
| --- | --- |
| `server/` | Loopback-only local service stand-ins, persistence and protocol tests |
| `scripts/` | Preparation, owned-run control, diagnostics and scoped audits |
| `missions/` | Original experimental mission and traversal rules |
| `patches/` | Scoped source increments for a separately obtained RPCS3 tree |
| `tools/content_capture/` | Optional private evidence capture and durable handoff tools |
| `tools/ps4_setup/` | Original preparation helpers and narrow patches for the PS4 runtime |
| `tools/launcher/` | `Destiny.exe`: the one-click Windows launcher and its Settings window, over the scripts in `tools/ps4_setup/` |
| `tests/` | Additional regression cases |
| `ps4/` | Active Rust preservation services, tools, research docs and canonical harness |
| `docs/` | Current contributor checkpoint, full-game coverage matrix and publication provenance |
| `notes/` | Imported PS3/PS4 research journals and historical evidence |
| `data/` | Derived PS3 schemas, logs, update diffs and checksum manifest (no game files) |

## Development

You need Python 3.14 and a Rust toolchain; PowerShell 7 for the Windows helpers. The checks CI runs, none
of which need game files:

```sh
python -m venv .venv && . .venv/bin/activate      # Windows: .venv\Scripts\activate
python -m pip install -r requirements.txt
for d in server scripts tests tools/content_capture; do python -m unittest discover -s $d -p 'test_*.py'; done
cd ps4/d1-server && cargo test --workspace --exclude d1-oracle --exclude d1-activity-host
```

With your own inputs, `D1_EBOOT=<eboot.elf> D1_REPO=<repo root> cargo test --workspace` also runs the
tests that need the game executable; they skip without it. Set `D1_LOCAL`, `D1_RPCS3` and `D1_USRDIR` to
your own runtime locations for the PS3 helpers; the ignored `local/` directory is for private inputs and
generated state. Inspect native launch and input tools before running them, and never stop unrelated
emulator or service processes. Missing inputs, skips and blocked native acceptance must stay explicit:
passing checks do not mean the game is playable.

## Frame rate and resolution (lab)

Destiny 1 on PS4 ran at 30 frames a second in 1080p. In the lab it can run faster and sharper:

- `tools/ps4_setup/d1-video-patch.py --fps 60 --res 2560x1440 --out <file>` writes one client patch
  for both (frame rates 10 to 1000, render sizes up to 3840x2160), passed to the lab launchers as
  `-ClientPatch`. Above 2048 wide or high it needs the project's
  [shadPS4 fork](https://github.com/p3n1cillin/project-tiger-shadps4) (branch `d1`).
- The fork also holds a rate while the game runs (`D1_FPS=N`, or `D1_FPS=0` for uncapped) and keeps
  the game's per-tick rules (rate of fire, the jump) the same at every rate.
- The game's own Settings → Display menu chooses them too: 30, 60, 100, 144, 240 or uncapped, live,
  and 1080p, 1440p or 4K for the next start (the new labels are in English only so far).

Details and measurements: [native settings](notes/ps4-56578-native-video-settings-2026-11-03.md),
[frame rate](notes/ps4-56578-frame-rate-2026-11-02.md),
[resolution](notes/ps4-56578-resolution-2026-11-03.md).

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md). In short: a focused pull request titled `area: summary`, with what
you ran and what you saw. CI checks it, a maintainer reviews it, and once approved and green it merges
automatically. Labels show where it stands. Never attach game files, raw private traces, keys, credentials
or personal information. Community rules are in [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), and security
reports go privately via [SECURITY.md](SECURITY.md).

## Licence and third-party rights

The project is licensed under the GNU General Public License, not the AGPL; [LICENSE](LICENSE) holds the GPL version 2 text. Each file's SPDX header gives its terms:

- **The PS4 route** (`ps4/`, `tools/`, `lab/`, `tests/`) is **GPL-2.0-or-later**. The "or later" is required, not optional: the PS4 servers build on shadPS4's GPL-2.0-or-later shadNet schema and link Apache-2.0 crates (prost, ring and others), which GPLv3 can combine with and GPL-2.0-only cannot ([licensing](ps4/design/licensing.md)).
- **The retained PS3 route** (the RPCS3 patches and the original PS3 files without their own notice) is **GPL-2.0-only**, as RPCS3 is.

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), and [CREDITS.md](CREDITS.md) for whose work is used. Preserve upstream copyright and licence notices when applying patches. Source licensing does not cover Destiny assets, executables, firmware, trademarks or third-party binaries. Imported `data/` payloads retain their original ownership and are not relicensed by the project source licence.

Project Tiger is not affiliated with or endorsed by Bungie, Sony Interactive Entertainment, or RPCS3. Destiny and associated names and assets belong to their respective rights holders. There is no warranty, compatibility promise, legal immunity or announced playable release.

## Repository consolidation — 20 October 2026

`project-tiger-source` is the canonical public repository. It incorporates the former `d1reimagined` source/research history and `d1reimagined-data` snapshot/history. No separate companion repository is required. See [the migration record](docs/REPOSITORY-CONSOLIDATION.md) for preserved refs, layout and verification. Statements about separate private repositories in dated research records describe the original layout.
