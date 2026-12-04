# PS4 56578: sixteen mission endings, and four whole missions with the lab assist, run in game from their scripts (4 December 2026)

**Result.**
- 16 activities ran their real scripted completion through the full rewards screen, and CONTINUE was
  pressed on each: 14 story missions and 2 strikes. Each run began at the activity's last phase,
  using the start-phase knob.
  - 9 did it on their own scripts.
  - 7 needed the lab assist, which releases player-only waits synthetically.
- Four missions ran whole, from phase 0 to the rewards screen, with the assist: A Kell Rising,
  A Stranger's Call, The Garden's Spire and The Warmind. The strike The Shadow Thief also ran whole to its scripted completion, but its
  rewards screen was not seen in a frame.
- Nobody fought or walked in any of these runs. They prove the mission logic, not play.
- Two more endings completed in the scripts without a full rewards screen.
- Three activities crash the emulator in their last phase every time. The Devils' Lair crashes
  after its completion, and The Last Array crashed once.
- Two are refused by the client before any script runs.

Build 56578. Emulator: the deployed fork build `ef16cbda` (fork `d1`), except for the Devils' Lair
crash runs me78c to me78e, which used test builds of the fork's guest-signal changes; they were
deployed temporarily and the deployed build was restored after each.

Servers: `main` at 4ea59690 for the first two batches; cb03e4f2, 8e4ec0ed, 04eb7ea0 and d359b31c
later, as #475 to #480 merged; and local assist branches for the reruns (#477, before it merged).
Each run is named below. All runs stopped cleanly, and `config.json` was restored after each.

## Method

The lab's launch of A Guardian Rises is remapped to the target activity
(`D1_AH_ACTIVITY_REMAP=164:<index>`). The script bridge loads that activity's 56578 scripts from a
private table of activities with `regions=` entries, and starts at the given phase
(`D1_AH_SCRIPTS_START_PHASE=<index>:<phase>`).

Each phase's region comes from the scripts' own `@phase(name, region)` declarations. Each region
name is hashed (FNV-1) and matched to the world's slice-set table. The table is generated offline
and private (it names script identifiers only).

A run counts as completed when the host logs the activity's lifetime reaching 7 (the scripted
completion). The driver then takes a frame of the rewards screen and holds triangle for CONTINUE.
Cinematics on the way are skipped with the game's own skip.

## Completed, with the rewards screen and CONTINUE

| Activity | Index | Kind | Started at phase | Run |
|---|---|---|---|---|
| A Kell Rising | 214 | story | 4 | me214 |
| The Ruling House | 216 | story | 4 | me216 |
| A Stranger's Call | 184 | story (Venus) | 5 | me184 |
| Eye of a Gate Lord | 193 | story | 4 | me193 |
| The Silent Fang | 220 | story | 3 | me220 |
| Wolves' Gambit | 223 | story | 4 | me223 |
| The Garden's Spire | 200 | story | 8 | me200 |
| The Shadow Thief | 84 | strike | 7 | me84 |
| The Devils' Lair | 78 | strike | 7 | me78 (completion in the host log; the rewards-screen frame is from me78e) |

On The Garden's Spire, the server logged "no rewards-table row for activity 200: completed with no
reward". The rewards screen showed the player row with no item rewards.

## Completed in the scripts, rewards screen not complete

- **The World's Grave (176, phase 4, me176).** The rewards screen came up, but the player row never
  filled: the spinner stayed and CONTINUE stayed greyed. The store logged the grant as
  `incomplete source=script`.
- **Exclusion Zone (196, phase 5, me196).** The host logged the completion. The frame 15 s later,
  and the frame after CONTINUE, both showed a loading screen. The rewards screen was not seen. The
  store logged "no rewards-table row for activity 196".

## Crashed

Queen's Ransom (218), A Rising Tide (202) and Mars strike 82 crashed the emulator in their last
phase, every time they ran (twice each). The Last Array (172) crashed once, then completed on a
retry with the assist (me172a). The Devils' Lair ran four times. It crashed every time: three times after CONTINUE, having
completed first (me78, me78c, me78e), and once before its completion (me78d). Every
crash on the deployed emulator was `Unhandled Exception 0xc0000005` at eboot + 0x5d3c0, on a pthread
job thread (`job #N/4`).

**eboot + 0x5d3c0 is not the first fault.** The emulator's own fault handler sends an access
violation to the game's SIGSEGV handler. That handler (the game's crash reporter) walks its rbp
chain to collect a stack, and the walk faulted at + 0x5d3c0: the guest handler was entered from a
host frame whose chain did not end.

A test emulator enters guest signal handlers through a zero frame record (`D1_GUEST_SIGNAL_FRAME`)
and logs each dispatch. On it, The Devils' Lair (run me78c, eboot loaded at 0x5000000):
- The game's handler ran to the end. It wrote its crash report (thread `job #0/4`, state
  in world, `cosmo_portal_1` loaded) and tried to upload it.
- The real fault then went unhandled at **eboot + 0x4cd7ea**. That is a data read
  (`and rbx, [rdi+rax+8]`) inside a loop that releases entries from a handle pool, during the
  world teardown after CONTINUE.

A further logging change (run me78e) records the fault's data address and the registers: a read
at address 0x8, with rdi (the block's data pointer) and rax (slot times stride) both 0, and rcx =
0xadc0. A static reading of the code puts the entry's handle in block 695 of the game's handle
manager, and has that block's 64-byte descriptor all zero; the descriptor itself has not been read
at runtime yet. The code is a per-frame flush of a deferred-command queue (details in Next).

Queen's Ransom, A Rising Tide and strike 82 ran only on the deployed emulator, where only the
crash reporter's fault at + 0x5d3c0 is seen. That their root fault is the same one is likely but
not yet seen. Whether the stale pool
entry is the game's own or an emulator mapping problem is open.

## Stalled in the last phase (no completion in 6 minutes)

The analysis replayed each phase offline with the real sidecar and one spawned player, and found
these waits:

| Activity | Index | Phase | What it waits on | Released offline by the lab assist |
|---|---|---|---|---|
| The Warmind | 170 | 4 | the Fallen beacon's destructible kill | yes (existing) |
| The Black Garden | 204 | 9 | a player inside the ledge monitor volume | yes (existing) |
| The Dark Beyond | 174 | 8 | the interactable objective (take the Ghost) | after a classifier fix (#477) |
| Chamber of Night | 180 | 7 | the interactable objective | after a classifier fix (#477) |
| Fist of Crota | 207 | 1 | the knight boss's `is_alive` / health fraction | after a classifier fix (#477) |
| Cayde's Stash | 241 | 4 | none: the client refused the activity | no |

For Cayde's Stash (run me241), the client logged that activity 241 "is lacking permissions" and
refused the world transition (the "urchin" error). Its scripts never started. The Dreadnaught (275,
run me275a, started at phase 5 with the assist) was refused the same way. It needs an unlock outside the
ten flags that clear the same wall for the Director's activities (design/activity-launch.md §3.6).
The fix is not found yet.

The lab assist (`D1_AH_SCRIPTS_ASSIST`, lab only) releases player-only waits after a delay and
logs every release as `⚠ ASSIST (lab, synthetic)`. A run that used it is not a played mission.

## Endings rerun with the lab assist

| Activity | Index | Phase | Run | Result |
|---|---|---|---|---|
| The Warmind | 170 | 4 | me170a | full rewards screen, CONTINUE (8 releases) |
| The Black Garden | 204 | 9 | me204a | full rewards screen, CONTINUE (13 releases) |
| The Dark Beyond | 174 | 8 | me174a | full rewards screen, CONTINUE (9 releases, the Ghost interaction among them) |
| Chamber of Night | 180 | 7 | me180a | full rewards screen, CONTINUE (7 releases) |
| Fist of Crota | 207 | 1 | me207a | full rewards screen, CONTINUE (7 releases, the knight boss's `is_alive` and health among them) |
| The Dark Within | 168 | 2 | me168a | full rewards screen, CONTINUE (13 releases) |
| The Last Array | 172 | 3 | me172a | full rewards screen, CONTINUE (5 releases) |

## Whole missions with the assist

**me214y ran A Kell Rising from phase 0 to its scripted completion.** The phases ran 0, 1, 2, 3, 4,
then the lifetime reached 7, the rewards were forwarded, and CONTINUE was pressed. The lab Guardian
never moved or fought. The assist released 22 player-only waits, each logged as synthetic.

Two of those releases were a new kind. The first try, me214w, stopped in phase 1:
- The dock phase's only writer of the variable `main` waits on is a startup thread in another
  bundle.
- The host's active bundles follow the client's own slice set, and the Guardian never walked to the
  dock, so that thread never started. Nothing was waiting, so there was nothing to assist.
- The assist now activates that bundle, as the region entry a player would make, when a blocked
  wait reads only a variable that a held-back thread writes (#477).
- In me214y this happened twice: once for the dock and once for the den's ledge.

The evidence is the host log. The driver's F12 frames produced no file in this run, so there is no
frame of the rewards screen. A first attempt (me214x) lost the Vulkan device on the present thread
23 s in, so it says nothing about the scripts.

**A Stranger's Call (mw184)** ran from phase 0 through all six phases, with 7 releases: the
shattered coast, the sensors, the entrance, the Vex conflux, resisting the Vex, and the engineering
outro. It reached the full rewards screen (frame checked), and CONTINUE was pressed.

**The Garden's Spire (mw200)** ran from phase 0 through all nine phases, with 19 releases. **The
Warmind (mw170)** ran through all five, with 6 releases. Both reached the full rewards screen
(frames checked), and CONTINUE was pressed.

**The Shadow Thief (mw84)**, the strike, ran whole from phase 0 through all eight phases (the launch
tubes, the moon throne, the bay's eye, the tank, the chase and the boss) to its scripted completion,
with 35 releases. The frame 15 s after the completion shows a loading screen, so the rewards screen
is not confirmed.

Whole runs that stopped, without a crash. Each names the wait the assist does not cover yet:

| Mission | Stopped in | Wait |
|---|---|---|
| The Ruling House (216) | phase 1 | a function over a variable that a held-back thread sets (fixed by #480 after the run) |
| Eye of a Gate Lord (193) | phase 0 | a world object's active state (the Vex node to scan) |
| The Silent Fang (220) | phase 2 | a variable whose writer thread never started (not held back by a bundle) |
| Wolves' Gambit (223) | phase 2 | the invasion's timer, or eight squads lost |

## Next

- **The crash at eboot + 0x4cd7ea.** It is a per-frame flush of a deferred-command queue. One entry's
  handle resolves through the game's handle manager to block 695, whose descriptor is all zero. The
  crashes come at slice-set transitions. The next run dumps the block descriptors and the queue
  entries at the fault. That separates three cases: a freed block, a garbage handle, or a race with
  another thread.
- **The assist's next cases:** world-object state, writer threads that never start, and timers.
- **Rewards:** rows for 196 and 200, and the incomplete grant on 176.
- **Permissions:** what Cayde's Stash (241) and The Dreadnaught (275) need.
- **Frames:** why the driver's F12 frames sometimes produce no file.
