# Vault of Glass: a five-player live capture (29 November 2026)

The Discord member who shared the earlier batches also recorded a full Vault of Glass run on Bungie's live servers, on an Xbox 360 (build 51539, the same plugin), with five players. The capture stays private. This note records what it shows and which fixtures it changed. Values read from it are 51539 test targets, not 56578 constants: every start and timing here comes from build 51539 and has not been seen in the 56578 client. Times are seconds from the start of the host's session; incident numbers are 51539's (56578 equivalents come from `incidents-51539-to-56578.tsv`). One run, one console (the fireteam leader's), so it shows what the activity host sends to that console and what that console sends back.

## Fixture changes

- **Start slice set.** The live join names the level-26 Vault of Glass (activities.tsv index 12, world `venus_raid_1`). The live start slice set is 224, a public region with its own public instance. Our row said 120 (the 2014 start bubble). Index 12 is now a captured start (`start_source=capture`, `status=cross-checked`); 13, 14, 619 and 623 take the same start (`capture of 12`). Only index 12 was observed. `start_public` is unchanged (1): slice set 224 is public in our world.
- **Darkness zones.** `definitions/raids.json` marked every Vault of Glass encounter a darkness zone. The host's hard-wipe row is armed 386.6-1770.3 s, 1923.9-2244.2 s and 2361.8-2751.7 s, and clear during the opening on the public instance, the corridor, the walk to the Gorgons and the jump. So "Opening the Vault" and "The Glass Throne approach" (the jump) are now `darkness: false`; the other six stay true, now labelled `live-capture`. Which segment is which encounter is our reading.
- **Capture sequence.** `sequences/raid-vault-of-glass.json` is the output of `tools/ps4_setup/d1-activity-sequence.py` on this capture (stages, first-served groups, trigger crossings, segments), and the definition names it. It holds slice sets 224, 16, 128, 136 and 144, and none of the capture's incident contents.

## Encounter timeline (our reading)

| segment | start | end |
|---|---|---|
| wait after launch | 14 | 76 |
| opening, public instance | 76 | 266 |
| corridor (private regions 16 and 128) | 266 | 386 |
| Confluxes | 386 | 996 |
| Oracles | 996 | 1537 |
| Templar | 1537 | 1770 |
| walk to the Gorgons (no hard-wipe) | 1770 | 1924 |
| Gorgons labyrinth (three attempts, two wipes) | 1924 | 2244 |
| jump (no hard-wipe) | 2244 | 2362 |
| Gatekeeper | 2362 | 2561 |
| Atheon | 2561 | 2751 |
| completion, then a 300 s timer | 2751 | 3051 |

Checkpoints are pairs of `insertion_point` incidents (51539 2938, 56578 3732) at each encounter start: Confluxes, Oracles, Templar, Gorgons, jump entry, Gatekeeper and Atheon, not the opening. A wipe re-emits one `insertion_point` with the last pair's index. The fixture's `checkpoint` flags are not changed by this note (see open items).

## Other observations

- A wipe runs the same way twice: the client reports a death, the hard-wipe timer row starts within 0.7 s, about 7 s later come the `hard_wipe` incident (51539 2370, 56578 3026) and one `insertion_point`, the lifetime goes 3 -> 0 for about 2.4 s while every sequence row is reset, then 0 -> 3 and the client sends its start-up spawn incident again. Membership and the public instance are untouched.
- Five players: the leader's console starts the mission host and, about 24 s later, the public instance for region 224; the other four join it. Only the join and completion incidents are sent once per member; everything else is sent once. No relay messages, so a peer-to-peer mesh.
- Rewards are server pushes (no investment claim): stack pushes at three of the four checkpoint incidents, the chest just before activity-complete, one more item after leaving.
- 138 of 937 sensor keys the host served are in none of our slice sets (mostly late rows of the Templar, Atheon, Gatekeeper and Confluxes groups). The 51539 raid rows are not identical to 56578's: use the capture for timing and incident meaning, not for row indices.
- No restored Vault of Glass script exists in 56578 (the file only names the activity and a start slice), so the encounter logic has to be driven from this data.

## Open

- The `checkpoint` flags in `raids.json` (opening true, jump false) disagree with the capture (opening none, jump entry yes); not changed here.
- The wipe/restart sequence, per-member fan-out of join and completion incidents, the opening as a public instance in region 224, and the Templar teleport and Gorgon attempt loops are not implemented.
- Needed from the contributor: event wall-clock times, a non-leader capture, a checkpoint relaunch and a hard-mode run.
