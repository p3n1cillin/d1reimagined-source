# Roadmap: from here to the whole game

Updated 4 December 2026. **Update this file in the same pull request as any change that moves a
milestone.** [`docs/STATUS.md`](../../docs/STATUS.md) has the evidence, row by row.
[`docs/COVERAGE.md`](../../docs/COVERAGE.md) lists every Year 3 system. [`TODO.md`](TODO.md) is the work queue.

The goal is all of Destiny 1 as it stood in Year 3 (Rise of Iron), playable on PS4 build 56578 through
the project's shadPS4 build and local servers:
- every story mission, strike, raid and patrol;
- Crucible;
- fireteams;
- every class, subclass, ability and weapon;
- the Tower and its vendors;
- progression;
- persistence.

It must behave as the original did for a human player, with values from the game's own data or from
live-server captures. **The complete game is not playable yet.**

The words used below:
- **in game**: seen in a lab run on build 56578; the cited note names the run.
- **offline**: unit tests, static exports or synthetic responses only.

The old August version of this file (boot gates up to orbit) is in git history. Every gate in it is
now passed.

## Where we are

| Milestone | State | What is left |
|---|---|---|
| **1. Boot to orbit and the Tower** | **Done, in game.**<ul><li>Sign-on, character select and orbit (run base1).</li><li>Creating a Titan, Hunter or Warlock (runs new1 to new6).</li><li>The Director, which launches Restoration (sense125).</li><li>Tower North with vendors and purchases ([purchase notes](../../notes/ps4-56578-vendor-purchase-2026-10-30.md)).</li><li>The whole Tower: the lab walker takes a Guardian from Tower North into the plaza and down to the hangar level. The client changes area twice and each area's characters go live, 49 squads in three groups (tc4, tc5; lab walker on chosen waypoints; [Tower areas](../../notes/ps4-56578-tower-areas-2026-12-03.md)).</li></ul>Run ids and notes are in STATUS. | Persistence of a created character across restarts is unverified. Selling, refunds (Eververse only) and mark prices. The plaza and hangar characters are a stand-in list (`d1-tower-npcs.py`). In the plaza and its Vanguard room, Lord Shaxx's, Eris Morn's, Arcite 99-40's and Ikora Rey's screens and the Exotic Armor Blueprints kiosk open, and on the hangar level Xûr's and the Emote Collection kiosk (tc7 to tc17, [Tower areas](../../notes/ps4-56578-tower-areas-2026-12-03.md)). |
| **2. Emulator: speed, resolution, loading** | **Mostly done, in game.** Rebased onto upstream shadPS4 9e69bc0b (fork PR 19). The lab runs fork `d1` b5088541 (3 December): fork #26 ends the fiber frame chain, fixing the crash in the game's stack walk at mission complete and on Tower arrival (ec1, tc1 to tc5). Fork #25 adds three contributor knobs: the menu cursor under the mouse, a frame-rate guard and keyboard prompts.<ul><li>Frame rate, one run (vm3, emulator 8c12f69f), AGR hangar spawn at 1080p on the test PC (RTX 2060 SUPER): uncapped about 110–120 fps sustained and 176 peak, with `D1_OUTER_CADENCE_FOLLOW=1` and the 60 Hz patch.</li><li>1440p and 4K render at their size (vd2, vd3, vd5).</li><li>Load time: boot to the hangar phase took 105 s in run hr4 (emulator c6eb4bcb), against 207 s in hr3. The server's stand-in waits are cut; the game's own I/O was about 9 s of hr3's 207 s.</li></ul> PC QoL knobs: fullscreen, FSR/RCAS, overlay, focus mute, present mode, ADS on the right mouse button. | The colour-LUT fix (`D1_LUT_ONCE`) breaks colours at 1080p, so it stays off. The Ghost over the palm (F54). Character rendering (F47). Heavier scenes than the hangar are unmeasured since the rebase. |
| **3. A Guardian Rises, start to finish** | **Partial, in game.** Both halves run on the real 56578 scripts:<ul><li>to the hangar (agr19 to agr24);</li><li>from the last phase through the completion, rewards, CONTINUE, the reveal and Tower North (gh64; since the crash fix, with no crash in six runs, ec1 and tc1 to tc5).</li></ul>A hand-played run has a self-advancing schedule (#437). | No single run plays the hangar fight through: the unattended fighter dies there in some runs. See milestone 6. |
| **4. Story missions** | **Endings in game; one whole mission with the lab assist.**<ul><li>Restoration's first objective, where the Ghost deploys at the crash site (rst25), and its ending (rst29).</li><li>4 December: started at their last phase with the start-phase knob, 14 story missions ran their own scripted completion to the full rewards screen and CONTINUE. Seven did it alone: A Kell Rising, The Ruling House, A Stranger's Call, Eye of a Gate Lord, The Silent Fang, Wolves' Gambit and The Garden's Spire. Seven needed the lab assist: The Warmind, The Last Array, The Dark Within, The Dark Beyond, Chamber of Night, Fist of Crota and The Black Garden ([notes](../../notes/ps4-56578-mission-endings-2026-12-04.md)).</li><li>Two missions ran whole, from phase 0 to their completion, the rewards screen and CONTINUE, with the lab assist releasing player-only waits: A Kell Rising (me214y, 23 releases) and A Stranger's Call (mw184, 13). The assist is synthetic, so these were not played missions. Four other whole runs stopped on waits the assist does not cover yet: a world object's state, a writer thread that never starts, and a timer.</li><li>The Speaker (spk3, spk7) and The Awoken (awk5) cinematics play.</li></ul> | <ul><li>Queen's Ransom, A Rising Tide and Mars strike 82 crash the emulator in their last phase every time. The root fault is a read in a handle-pool release loop at eboot+0x4cd7ea; the 0x5d3c0 signature was the game's crash reporter walking its stack (fork logging under test).</li><li>The World's Grave and Exclusion Zone complete in the scripts but their rewards screen is incomplete: an incomplete grant, and no rewards-table rows.</li><li>The Summoning Pits looped in the lab; the assist fix (#479) completes it offline, but it has not been rerun in game.</li><li>Cayde's Stash and The Dreadnaught are refused by the client ("lacking permissions"); the unlock they need is not found.</li><li>About 30 activities have 56578 scripts; the rest need theirs written.</li><li>Each mission still needs a player who can walk and fight it.</li></ul> |
| **5. Strikes, raids, patrol, public events** | **Two strike endings in game; the rest offline.**<ul><li>The Shadow Thief and The Devils' Lair ran their scripted completion from their last phase to the rewards screen and CONTINUE (4 December).</li><li>Live-capture fixtures: start slice sets for most activities (#419, #425); Vault of Glass: public start 224, darkness zones, checkpoints and a capture sequence (#428); Crota's End; patrol and public-event captures (#328).</li></ul> | The Devils' Lair crashed in all four runs: after CONTINUE in three, before completion in one. It is the same root fault as above. Mars strike 82 crashes in its last phase. The Summoning Pits looped in the lab; #479 fixes it offline. Bungie's wipe in a darkness zone is built behind `D1_AH_HARD_WIPE`, offline only (#442). The raid encounter logic (the Templar teleports, Gorgon attempts) is not implemented. No 56578 script exists for Vault of Glass. |
| **6. A player that plays** (lab bot for unattended runs and testing) | **Partial, in game.**<ul><li>The smooth walker beat the old walker (nr1, #426).</li><li>The game's own AI nav mesh is decoded and the walker plans over it (#430). Over the hangar legs the mesh route matched the hand route and, at a 1.2 m margin, beat it on the return (6.5 s against 7.6 s, no recovery; nm4, nm5).</li><li>The host writes its live mission state (#427). The goal loop reads it, skips cutscenes, and walks recorded phase routes where the server names no position. A Guardian Rises ran from the start to phase 3 (Enter the Wall, then the Breach's weapon trigger) in gc4 and gc5.</li><li>The walker crosses the whole Tower over its nav mesh in seven legs (tc4, tc5). The plan allows no gap crossings to the plaza and crossings of at most 2 m below it; with the default 4 m limit it stalled (tc3).</li></ul> | <ul><li>The AI nav mesh has no polygons inside the Wall or on player-only climbs. The terrain collision is decoded, but the Wall's model collision is only placed at runtime (a live physics-world read is next).</li><li>The probe pairs trigger-volume refs with the wrong boxes.</li><li>The goal loop's nav-point mapping is unproven.</li><li>Combat: enemy types, shields, ammo and supers are not decoded.</li></ul> |
| **7. Classes, subclasses, abilities, weapons** | **Partial.** In game:<ul><li>each class's starter gear (new1 to new6);</li><li>the Striker's ability rows ([#134](https://github.com/p3n1cillin/d1reimagined-source/issues/134));</li><li>the Khvostov fires and kills, and shows its sight reticle (gh40, gh41);</li><li>equipping ([equip notes](../../notes/ps4-56578-equip-2026-11-01.md));</li><li>dismantling (sense125).</li></ul> | Other subclasses and node choice, ammo and stat fidelity, the other weapon archetypes, exotics. |
| **8. Progression and persistence** | **Partial.** In game: level-1 fixtures (level1-run2; not the default), and account settings persist (set2, set3; #387). | XP from the game's curves (900 is a placeholder), Light, reputation, three characters per account, and a character that survives restarts. |
| **9. Multiplayer: fireteams and Crucible** | **Not started in game.** From live captures:<ul><li>a mission is hosted by the leader's console with a public instance beside it;</li><li>members join it;</li><li>peers form a mesh with no relay;</li><li>one Vault of Glass capture shows five members hosted by the leader (build 51539; #428 note).</li></ul> | A second client in the lab, fireteam invites, peer sessions, Crucible matchmaking and private matches. Each peer needs its own account record. |
| **10. Release** | **Started: tester build 0.1.0 is published** (a [GitHub pre-release](https://github.com/p3n1cillin/d1reimagined-source/releases/tag/v0.1.0), 4 December). Tester releases are zips of the source with our own prebuilt binaries (`Destiny.exe`, the emulator fork, the five servers); testers bring their own dump of build 56578 (owner's decision, 3 December). `Destiny.exe` has a console-style home and Setup screen (#451, #453, #465); tester mode checks the dump against the pins, unwraps the ELF and builds the manifest from it, and runs the prebuilt servers in place (#455, #464); `tools/release/New-TesterRelease.ps1` packs the zip, and [TESTING.md](../../docs/TESTING.md) is the guide. The published zip (source fde3ef88, emulator fork `d1` 1b65e878), unzipped on the lab PC with a fresh data folder: Prepare game data wrote the manifest and ELF (both pins matched), `Destiny.exe --orbit` reached orbit (run gui6) and `--mission1` started A Guardian Rises to its opening cinematic (gui7). | A run on a fresh PC, other regions' 01.33 (docs/REGIONS.md), and the Tower from a release. |

## Next, in order

1. **Navigation good enough for any mission.**
   - A player walk mesh where the AI mesh has none: place the Wall's collision from a live physics-world read, then build a walk mesh (Recast).
   - Fix the probe's trigger-volume pairing, and generate the objective, trigger and volume table for every mission from the game's object names.
   - Then A Guardian Rises from start to the hangar unattended, and Restoration's middle, from objectives rather than recordings.
2. **Combat that survives.**
   - Decode enemy type, shield, ammo and super state from memory.
   - Then repeat the hangar fight until A Guardian Rises plays through in one run.
3. **Story missions in order.**
   - Restoration's middle, then The Dark Within.
   - Then each later Earth mission from its 56578 scripts, recording which systems each one needs.
4. **The first strike** (The Devils' Lair), with its live-capture fixtures.
5. **Bungie's architecture as the spec.** Check our hosts against Bungie's published design (mission, bubble and public hosts; sensors and reconcile; the physics host on a console), add checkpoint relaunch from the server's `insertion_point` incidents, and replay live captures against our host as conformance tests.
6. **Multiplayer groundwork:** a second emulated client in the lab, then a two-player fireteam in a mission.

## How to keep this file honest

- A milestone moves only on evidence: a run id, build 56578 and the emulator commit for in-game claims,
  or the tests for offline ones.
- Live-capture values are build 51539 test targets, not 56578 constants. Say which.
- If a claim here and a note disagree, the later note wins. Fix this file in the same PR.
