# PS4 56578: the Director by pad, measured, and a client launch from it (6 December 2026)

Follows `notes/ps4-56578-director-2026-11-07.md`. On 6 December the lab drove orbit and the Director by
posted pad keys in two held-orbit runs after Restoration (166): dc166b (20261206-163139Z) and dc166c
(20261206-165502Z). Deployed emulator (fork `d1` 5fc3a74b, the region build), the project's own servers from `origin/main` e8d1a3e0. Every step was checked on a frame the
emulator saved itself (F12). One session each: the numbers below are what one session measured, recorded
in `lab/director/calibration-56578.json` with their source, not constants.

## Orbit

- **Notices after the mission**, in this order both times: Crucible unlocked, Eververse grand opening,
  Age of Triumph (wait until its OK shows), the Destiny 2 pre-order panel (Circle, because the
  Pre-order buttons sit under the cursor), Venus destination revealed. Cross dismisses the others.
- **The cursor** starts at the centre (960,540 on a 1920x1080 frame) and moves about 0.95 px per ms of
  stick hold (300 ms moved it 295 px; 600 ms, 567 px). The orbit UI shifts about 15 px against it.
- **SET DESTINATION** is at (300,822): from the centre, A 690 ms then S 300 ms.
- **LAUNCH** is at (1585,822): from the centre, D 650 ms then S 300 ms.

## The Director

- Select on a node returns to orbit with the cursor back at the centre (seen twice in dc166c), so LAUNCH is
  planned from there.
- It opens on the Solar System page with the cursor hidden; a 40 ms nudge shows it, at the centre.
- **The planet buttons** (first frame): Venus (565,235), Reef (210,465), Moon (505,685), Earth (958,885),
  Mars (1580,440), Saturn (1530,815), Crucible (1278,228).
- **The Tower** sits at the centre. On this character its card reads "The Taken King: HANGAR STAKES,
  Cinematic"; Select sets it as the destination and orbit then shows HANGAR STAKES, Level 25, with LAUNCH.
  R1 did not change the card, and no other way to cycle the Tower's activities was found.
- **A planet map** is screen = (canvas - offset) x scale per book, from two hovered nodes
  (`director_launch.py --calibrate`):

  | Book | Scale | Offset | Checked by |
  | --- | --- | --- | --- |
  | Earth 2707330101 | (1.501, 1.486) | (257.2, 199.7) | Restoration (node 36) hovered as predicted; its card offers Resume and Restart |
  | The Reef 3295618674 | (1.499, 1.491) | (119.0, 132.7) | Vestian Outpost (node 17) hovered to its card |

  These hold for the scroll state right after the map opens. **The map pans against the cursor** by about
  a third of each move (cursor +242,+299 px moved the Reef map -88,-110 px), so reaching a node D px away
  takes a move of about D / 1.35; the planner does this. The Reef map opened with the cursor at (403,494),
  not on the planet button.
- On the Reef, A Key Awaits and The Awoken draw as empty rings and show no card on this character.

## A client launch from the Director

**Hangar Stakes (229), launched by the client and played to its end, with no lab assist acting in it** (run dc166c):

| UTC | |
| --- | --- |
| about 17:02:36 | LAUNCH pressed on orbit (HANGAR STAKES, Cinematic). |
| 17:02:39 | The activity host follows the client's launch: activity 229 (`cine_hangar`), no remap. |
| 17:03:57 | Its script starts (60 s after the client's first sensor update). |
| 17:04:03 | Client incident 2681: the cinematic starts. Frames show the hangar, Cayde and Holliday. |
| 17:05:43 | Client incident 891: the cinematic finished, 100 s later, with no input. |
| 17:05:45-46 | The script ends; the activity ends Completed; the client goes back to orbit. |

The lab assist was armed for triggers only, and it logged that the cinematic's waits read nothing it could
assist; it acted on nothing in this activity. An earlier launch (dc166b) had the assist armed for
cinematics too, and that ended the cinematic 15 s in, before the client's 891. So the client's own
incident is what ends this activity, and the assist had hidden that.

The host logs the activity complete when the script enters its state 3, before the cinematic plays
(incident 965 and the completion body go then). That is the order the script runs in; whether a live host
did the same is not known.

## Not measured

The other planet books, the node-state rows (`state_row`), the card-cycle key, and any non-English labels.
