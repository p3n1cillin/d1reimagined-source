# Unlock flags (build 56578)

The client decides what the Director shows and lets you launch from a plane of unlock flags. The
server serves them as a list of flag indices at value 2 (`D1_UNLOCK_FLAGS`, at most 50; with
`D1_STORE=1` the player store keeps its own copy, seeded from that list the first time). This page
records which flags the default list serves, what each one is for, and which flags must never be
served.

Where a meaning below says "needed by N activities" or "blocks N activities", it is read from the
game's own rules: `ps4/fixtures/56578/characters/activity-rule-programs.json` (the join and launch
expressions of all 653 activities; a row's `index` is the `index` column of
`ps4/fixtures/56578/worlds/activities.tsv`). In an expression, `[1, f]` reads flag `f` and a
following `[2, 0]` negates it, so `[[1, 3389], [2, 0]]` means "3389 must be clear". Flags no
activity rule reads were found with the requirement trace (below): the Director's own requirement
lists and display checks read them.

## The default list

`ps4/profiles/lab-base.env` and the launcher's new-Guardian route (`tools/launcher/Start-D1Session.ps1`)
serve these 36 flags. With them a Guardian can launch story missions, strikes, patrols, raids and the
Crucible, and the Director shows The Dark Below and House of Wolves as owned. 435 (the Dreadnaught and
the Taken King's activities) is left out since #726: our servers add it only for a picked activity
that needs it. With it the Director also shows the Dreadnaught.

```
98,419,433,440,830,832,833,834,2480,2539,2549,2667,2668,2669,2670,3520,3527,3531,3533,3534,3535,
3536,3544,3558,3568,3587,3594,3595,3912,5015,5021,5436,5987,5998,6018,6029
```

| Flag | What it does |
|---|---|
| 98 | Needed by 78 activities (the Crucible maps and playlists among them). |
| 419, 440 | Needed by the Cosmodrome's first activities: A Guardian Rises, Patrol the Cosmodrome, Restoration, The Dark Within, The Devils' Lair (10 rows). |
| 433 | No activity rule reads it; in the default list since October (notes/ps4-56578-blockers-2026-10-14.md). |
| 435 | Needed by 83 activities, among them every Dreadnaught activity (Patrol the Dreadnaught, The Dreadnaught, Dread Patrol, the Taken King strikes and King's Fall). Without it the Dreadnaught is empty. | **Not in the default list since #726**: our servers add it (and 128 for Vault of Glass) only for a picked activity that needs it (tools/launcher/activities.tsv), because some of that content still crashes or stalls.
| 830, 833, 834 | Read together by 116 activities' join rules (Crucible, the Dreadnaught's strikes and raids among them). The Director's Dark Below requirement reads 830 and 833; with them clear it is not met. |
| 832 | The Director's Dark Below requirement. Without it The Dark Below shows "requires". |
| 2480 | The level-15 subclasses (Bladedancer, Defender, Sunsinger): each definition's unlock list reads it (opcode 1), next to its class flag (Hunter 2493, Titan 2515, Warlock 2522). Unset, they show "Requires level 15" at any level. Source: the contributor's reading of the subclass definitions (#788); not yet confirmed by an export or a flag trace in this repo. |
| 2539, 2549 | No activity rule reads them; in the default list since October. |
| 2667 | No activity rule reads it; served with 2669 in the tested set. |
| 2668 | Needed by 146 activities: most story missions, strikes and patrols. |
| 2669 | Needed by The Dark Below's activities (Crota's End, The Undying Mind, The Wakening, Siege of the Warmind, Fist of Crota, Ritual of Sacrifice; 9 rows) and by the Director's Dark Below requirement. |
| 2670 | Needed by House of Wolves' activities (Prison of Elders, Queen's Ransom, A Kell Rising, the HoW strikes; 17 rows). |
| 3520, 3527, 3531, 3533, 3534, 3535, 3536, 3544, 3568, 3594, 3595 | The Director's DLC display: without them the expansions' missions show "requires The Dark Below / House of Wolves". |
| 3558, 3587 | No activity rule reads them; in the default list since October. |
| 3912, 5436 | No activity rule reads them; part of the tested set (removing them together with 3389 left The Dark Below unowned in one test, but that test also changed 3389). |
| 5015, 5987, 6018 | No activity rule reads them; part of the tested set. |
| 5021 | Needed by 117 activities (the later story missions, strikes and patrols). |
| 5998, 6029 | Needed by about 70 activities each, among them Rise of Iron's (The Plaguelands, Blighted Chalice, A Khvostov Rising). |

## Never serve these

Each ban comes as a pair, one flag from each of two ranges, and each activity's rule wants both of
its pair clear.

| Flags | Blocks | Seen as |
|---|---|---|
| 3389, 305 | All patrols (Cosmodrome, Venus, Mars, Moon, Dreadnaught, Plaguelands) | "banned" on the patrol node |
| 3390, 307 | Raids and the Prison of Elders / Challenge of the Elders (13 rows) | |
| 3391, 308 | The Tower, Vestian Outpost, Iron Temple, The Lighthouse | the Tower will not load |
| 3392, 309 | Story missions (86 rows) | "banned" on story missions; the expansions show "requires" |
| 3393, 310 | Strikes and strike playlists (25 rows) | strikes will not launch |
| 3874 | The Crucible (78 rows) | Crucible ban |
| 2838 | Read every frame by a settings check (0x546F20); when set, sign-in sends the Guardian into A Guardian Rises instead of orbit | |

The launcher's new-Guardian route served 305 and 3389 (added in October so the Director's Earth page
showed its nodes, before the patrol rule was read; see notes/ps4-56578-patrol-worlds-2026-12-07.md),
so a created Guardian was banned from every patrol. The default list above serves neither.

## Not covered

- **The Plaguelands' story missions do not show** with this list, although their rules pass (they
  need 5021, 5998 and 6029, and 309 / 3392 clear). Rise of Iron offers its missions through its
  quest line, so the missing piece is probably the quest, not a flag.
- **Ownership.** The client also has offer keys (docs: `ps4/design/signon-and-entitlement.md`). With
  no add-on packages it finds only the base game's. The flags above are enough for the Director and
  for launching; nothing here grants an offer key.

## An existing player store

The store keeps the list it was seeded with. To bring an existing Guardian to the default list while
the game runs, append one line to the run's `store-control.txt` (it applies from the next sign-in):

```
unlock -3389 -305 -309 -3392 -307 -310 +435 +830 +832 +833 +2667 +2669 +3912 +5015 +5436 +5987 +6018
```

## Finding a flag yourself

The emulator's `D1_FLAG_PROBE=1` logs flag reads. With `D1_FLAG_TRACE_FILE=<path>` (and
`D1_FLAG_TRACE_SECS=20`), creating that file at the Director logs every flag read and every
requirement result for 20 s: a `requirement NOT MET (site ...)` line follows the flag reads that
requirement made. See the emulator's `d1/README.md`.
