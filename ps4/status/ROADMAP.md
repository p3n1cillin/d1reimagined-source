# Roadmap: from here to the whole game

Updated 29 November 2026. **Update this file in the same pull request as any change that moves a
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
| **1. Boot to orbit and the Tower** | **Done, in game.** Sign-on, character select, creating a Titan, Hunter or Warlock, orbit, the Director, Tower North with vendors and purchases. | Persistence of a created character across restarts is unverified. Selling, refunds (Eververse only) and mark prices. |
| **2. Emulator: speed, resolution, loading** | **Mostly done, in game.** Rebased onto upstream shadPS4 9e69bc0b (fork PR 19, deployed as 7b9202fd). Measured in the AGR hangar at 1080p on the test PC (RTX 2060 SUPER; run vm3, emulator 8c12f69f): uncapped about 110–120 fps sustained, 176 peak, with `D1_OUTER_CADENCE_FOLLOW=1` and the 60 Hz patch. 1440p and 4K render at their size (vd2, vd3, vd5). Boot to the hangar phase in 88–105 s, down from 207 s (hr3): the server's stand-in waits are cut, and the game's own I/O is about 9 s. PC QoL knobs: fullscreen, FSR/RCAS, overlay, focus mute, present mode, ADS on the right mouse button. | The colour-LUT fix (`D1_LUT_ONCE`) breaks colours at 1080p, so it stays off. The Ghost over the palm (F54). Character rendering (F47). Heavier scenes than the hangar are unmeasured since the rebase. |
| **3. A Guardian Rises, start to finish** | **Partial, in game.** Both halves run on the real 56578 scripts: to the hangar, and from the hangar through the completion, rewards, CONTINUE, the reveal and Tower North. | No single run plays the hangar fight through: the unattended fighter dies there in some runs. See milestone 6. |
| **4. Story missions** | **Started.** Restoration in game: its first objective (the Ghost deploys at the crash site) and its ending work. The Dark Within reaches the dome. The Speaker and The Awoken cinematics play. | Restoration's middle and every later mission. Each needs its scripts, its public regions and a player who can walk and fight it. |
| **5. Strikes, raids, patrol, public events** | **Offline.** Live-capture fixtures:<ul><li>start slice sets for most activities (#419, #425);</li><li>Vault of Glass: public start 224, darkness zones, checkpoints and a capture sequence (#428);</li><li>Crota's End;</li><li>patrol and public-event captures (#328).</li></ul> | None played in game yet. The raid encounter logic (wipes, the Templar teleports, Gorgon attempts) is not implemented. No 56578 script exists for Vault of Glass. |
| **6. A player that plays** (lab bot for unattended runs and testing) | **Partial, in game.** The smooth walker (pure pursuit) beat the old walker in run nr1 (#426). The game's own AI nav mesh (about 55,000 polygons in one Cosmodrome extraction) is decoded and routes over it (branch lab/navmesh-main, in review). The host writes its live mission state to a status file (#427), and the goal loop reads it to walk to the current objective (branch lab/goal-loop, in review). | Over the nav mesh the walker was slower than the hand route in run nm1 (corner clearance; run nm2 tests a wider margin). The goal loop's nav-point mapping is unproven in game. Combat: enemy types, shields, ammo and supers are not decoded, so hangar fights still vary. |
| **7. Classes, subclasses, abilities, weapons** | **Partial.** In game:<ul><li>each class's starter gear;</li><li>the Striker's grenade, melee and super;</li><li>the Khvostov fires, kills and shows its sight reticle;</li><li>equipping;</li><li>dismantling.</li></ul> | Other subclasses and node choice, ammo and stat fidelity, the other weapon archetypes, exotics. |
| **8. Progression and persistence** | **Partial.** Level-1 fixtures in game (not the default). Account settings persist (#387). | XP from the game's curves (900 is a placeholder), Light, reputation, three characters per account, and a character that survives restarts. |
| **9. Multiplayer: fireteams and Crucible** | **Not started in game.** From live captures:<ul><li>a mission is hosted by the leader's console with a public instance beside it;</li><li>members join it;</li><li>peers form a mesh with no relay;</li><li>a raid hosted five members (#428 note).</li></ul> | A second client in the lab, fireteam invites, peer sessions, Crucible matchmaking and private matches. Each peer needs its own account record. |
| **10. Release** | Not started. | Contributors supply their own game and inputs; the project ships source only. |

## Next, in order

1. **Navigation good enough for any mission.**
   - Prove the nav mesh in game: in nm2 the walker should match or beat the hand route with fewer recoveries.
   - Confirm the goal loop's objective-to-position mapping.
   - Then walk Restoration's middle and the AGR hangar from the objective alone, with no recorded route.
2. **Combat that survives.**
   - Decode enemy type, shield, ammo and super state from memory.
   - Then repeat the hangar fight until A Guardian Rises plays through in one run.
3. **Story missions in order.**
   - Restoration's middle, then The Dark Within.
   - Then each later Earth mission from its 56578 scripts, recording which systems each one needs.
4. **The first strike** (The Devils' Lair), with its live-capture fixtures.
5. **Merge the emulator rebase into the fork's `d1`** (fork PR 19) and refresh STATUS/COVERAGE to the new build.
6. **Multiplayer groundwork:** a second emulated client in the lab, then a two-player fireteam in a mission.

## How to keep this file honest

- A milestone moves only on evidence: a run id, build 56578 and the emulator commit for in-game claims,
  or the tests for offline ones.
- Live-capture values are build 51539 test targets, not 56578 constants. Say which.
- If a claim here and a note disagree, the later note wins. Fix this file in the same PR.
