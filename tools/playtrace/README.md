<!-- SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->

# playtrace

Readers for `d1-playtrace` v1 files, the per-session recording the emulator fork writes when
`D1_PLAYTRACE=<path>` is set. Standard library only, Python 3.10+. Tester traces are private data:
never commit one; the tests build synthetic traces.

Run from the repository root:

```sh
python -m tools.playtrace summary <file> [--json]
python -m tools.playtrace waypoints <file> --min-dist 2.0 [--segment <state name or index>] [--json]
python -m tools.playtrace compare <file1> <file2> ... [--json]
```

- **summary**: duration, samples, effective rate, how it ended (stop kind, or truncated when the last
  line was cut off), states with timestamps, per-segment time and distance, hitches (gap events,
  frames over 100 ms), shaders over 50 ms, crash lines, and the input mix (pad, keyboard and mouse,
  or mixed). Distance sums 3D steps between consecutive readable positions; a step over 50 m in one
  sample, or the first position after a `teleport` event, is excluded and counted as a jump or
  teleport. A segment runs from one `state` event to the next (`(start)` before the first one,
  `(all)` when the trace has no state events).
- **waypoints**: x y z yaw t (ms) and a route number. A point is kept when it is at least
  `--min-dist` metres from the last kept one. A new route starts after unreadable positions, a jump
  or a teleport. `--segment` takes a state name (every occurrence) or a segment index from `summary`.
- **compare**: segments are matched by state name and occurrence number, and only those present in
  every file are compared. Per segment: `best` is the fastest, `fast` is within 10% of the best,
  `slow` is the slowest (more than 10% off), `mid` is anything between. A run that is best on some
  segment and slow on another is `mixed` overall; otherwise the overall label comes from the total
  time over the play segments. Play segments are the common `activity:in_world` ones (menus and
  Orbit waiting are left out of the overall); with none in common, every common segment is used and
  the output says so. `--all-segments` always uses every common segment. Runs with equal totals
  share a rank. In `summary`, `t_backwards` counts times `t` went back by more than 1 s (first line
  number given), and the duration is taken from the last `t`.

A truncated last line (a crash mid-write) is dropped and reported, never an error. Unknown `#` lines,
line types and `E` kinds are ignored. A file whose first line is not `# d1-playtrace 1` is rejected.
