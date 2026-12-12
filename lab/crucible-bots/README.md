<!-- SPDX-License-Identifier: GPL-2.0-or-later -->

# Crucible bots (lab, 56578)

Bot Guardians that play Crucible against you and each other, offline, on the project's local servers.
**Off unless you run it by hand.** Nothing here is part of a profile, the launcher or the servers: the
scripts attach to a running game and change only that game's memory, so closing the game undoes them.

Status: early. A 6v6 (you plus 11 bots) runs on Rusted Lands and the bots fight, but the aim is weak and
every address below was found in a live lab session on one PC. They are 56578 (01.33) addresses and need
re-deriving and review before anything here is trusted or wired into the launcher.

## How bots join a match

1. **Player record.** `phantom.add_bot` calls the client's own add-player function on the game thread
   (a short code cave, `phantom.call_live`) with a record built from player 0's (`build_record`).
2. **Character.** `phantom.dress` copies player 0's character data range into the bot's record and calls
   the game's set-definition function, so the bot wears your character's gear.
3. **Body.** `phantom.spawn_body` builds a biped for the record at a position (`at=`) or an offset from
   you. A dead bot's body is rebuilt the same way, **no sooner than about 6 s after death**: rebuilding at
   once crashed the client (0x65B7F2) in two lab runs.
4. **Teams.** `firetest.set_body_team` writes the body-team byte (array at `[eboot+0x25D9CC0]`, indexed by
   biped handle & 0x1FFF). You are team 0; bot *i* is `i % 2`. The game then blocks friendly fire itself.
5. **Localize.** A bot's record +0x620 set to the local identity (`firetest.localize`) is what lets bots
   damage each other, not only you.

## What drives them

- **Actions.** Each tick a cave copies player 0's action into every bot slot of the per-player update
  block (`eboot+0x26C70E0`, `+0x20 + i*0xE0`), then applies the bot's overrides (`actions.py`):
  - flags at +4: fire 0x800000, jump 0x10, crouch 0x1;
  - yaw +8 and pitch +0xC in radians (pitch positive is down);
  - move stick +0x20/+0x24;
  - weapon slot +0x80 (0 primary, 1 special, 2 heavy);
  - the bot's own eye position +0xA0..+0xAC, without which its shots come from your camera;
  - reload: +0x78 held about 0.5 s;
  - melee: byte +0x35;
  - grenade: byte +0x38;
  - super: byte +0x3A.
- **Brain** (`brain.py`, `Brain.step`, 15 Hz):
  - target choice and head aim with lead;
  - a fire gate, plus trigger pulsing for semi-automatic weapons;
  - reloads, switching primary and special, heavy about once a minute;
  - rushing to melee inside a few metres, grenades, crouch and jump.
  - Each bot gives up for 3–6 s on a target it has pulled at 10 times without a hit, assuming it is
    behind a wall.
- **Real ammo.** The held weapon (unit +0x83C) has its reserve at +0x2490 and its magazine at +0x2494.
  `firetest.refill` tops these up, so bots no longer dry-fire.
- **Hit feedback** (`dmghook.py`). The HUD's damage handlers (dealt: 0x73F3D0; received: 0x73F6B0) are
  patched to copy each damage event into a ring buffer. Each event carries:
  - hit position and direction;
  - damage;
  - precision multiplier (about 2.16 on a headshot, 1.0 on the body);
  - victim or attacker biped.

  `run_team` pairs these into (attacker, victim, crit).
- **Learning.**
  - `Learner`: an evolution strategy over the aim and fight knobs, scored on kills, hits, crits and
    deaths.
  - `AimCal`: a pitch-offset bandit for each range band.
  - Crit height: learned from precision hits by anyone, including you.
  - Learned state goes to `bodylab/brain-memory.json` (git-ignored).
- **Spawns** (`spawnmap.py`).
  - Learns spawn points (position and facing) from where real players respawn.
  - Bots pick spawns far from enemies and near friends.
  - At the start of a match each bot is dropped once, so they don't all begin in one spot.
  - `spawnscan.py N` finds a map's spawns quickly: it drops you N times and parks an enemy bot on each
    spawn already used.
- **`noafk.py`** turns off the inactivity kick. It also puts in a guard for a null component read
  (0x82C6D9) that crashed the game once bots fired real ammo.

## Running it

You need Windows, Python 3, the project's emulator build and the local servers, set up as in
`tools/ps4_setup/README.md`. The scripts read game memory through `tools/ps4_setup/d1-winguest.py`.

1. Start a session on local servers and load into a Crucible map. The lab used Rusted Lands (135).
2. Add the bots, then run a match:

   ```sh
   py -3 lab/crucible-bots/bodylab/bodylab.py --attach --do "bots:11"
   py -3 lab/crucible-bots/bodylab/brainsrun.py 900
   ```

   `brainsrun.py` localizes every bot and runs the brains for that many seconds. It writes
   `bodylab/brainsrun.txt`, which ends with hits, crits, kill credits, look error and the aim calibration.
   Writing `stop` to `bodylab/brain-control.txt` ends it early.
3. Optional: `py -3 lab/crucible-bots/bodylab/spawnscan.py 20` records the map's spawn points.

`bodylab.py` without `--attach` would boot into the map through a script that needs the lab's enemy
content patch. That patch is built from game data, so it is not in the repository.

## Seen in the game

All runs: 56578 (01.33), the d1reimagined shadPS4 fork, local servers, Rusted Lands, one PC, December 2026.

| Area | State |
|---|---|
| Firing, reload, weapon switching (incl. heavy), melee, grenade | Working. A bot meleed the tester to death in 3.2 s. |
| Bots damage you and each other, teams, no friendly fire | Working. A 6v6 run gave about 104 kill credits in 6 minutes. |
| Precision hits | Working. Learned crit height 1.38 m over 18 hits. |
| Aim | Weak. About 0.5–0.8% of firing steps hit. Near range is best (about 4–6% at the best pitch offset); mid and long range are near 0. Per-pull look error is now logged to tell lag, lead and spread apart. |
| Supers | Input works (Golden Gun came out), but there is no reliable "super ready" signal, so it is off (`SUPER_SLOT=False`). |
| Spawn zones and flipping | Spawns are learned. Bots don't follow team zones or flips yet. |
| Health and shield fields | Not found yet. Damage numbers come from the hook instead. |
| PvE (strikes, Nightfalls, raids) | Not started. Needs enemy squads as targets, boss weak points and mechanics. |

## Where help is wanted

- **Aim.** Use the look-error log to separate turn lag, lead and spread, then add yaw/lead calibration
  from the hit tap.
- **Health and shield.** Find the fields, so bots can play around damage.
- **Movement.** Navigation from tester playtraces (`tools/playtrace`) instead of the bots' own steering.
- **PvE.** Bots fighting mission squads.
- **Opt-in toggle.** A clean launcher setting, once the addresses are re-derived and reviewed.

## Files

| Path | Role |
|---|---|
| `bodylab/bodylab.py` | Command console (`--do "cmd;cmd"`): `bots N`, `localize`, `brains SECS` and probes |
| `bodylab/phantom.py` | Add, dress and spawn bot players |
| `bodylab/actions.py` | The action-override cave |
| `bodylab/brain.py` | Brain, learner, aim calibration and `run_team` (the match loop) |
| `bodylab/firetest.py` | Teams, localize, ammo, and the probes these were found with |
| `bodylab/dmghook.py` | Damage-event tap |
| `bodylab/spawnmap.py`, `bodylab/spawnscan.py` | Spawn map, and fast spawn discovery |
| `bodylab/brainsrun.py` | Runs a match on an open game |
| `bodylab/goto.py`, `bodylab/shot.py`, `bodylab/noafk.py` | Positions, window screenshots, the inactivity kick |
| `lab/lab.py`, `director/director.py`, `perf/sampler.py`, `unlock/unlock_crucible.py` | Shared helpers: the game attach, entity probes, frame timing, the memory reader loader |
