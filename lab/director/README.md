# Director launch driver (56578)

`director_launch.py` plans, and with `--execute` drives, a launch of one activity index through the
Director by pad, the way the client launches it (no remap). It is **offline-built and UNCALIBRATED**:
nothing here has been seen in game.

```sh
python lab/director/director_launch.py --manifest <world_en.sqlite> --dry-run --index 195
```

The manifest (the 2020 world manifest as a SQLite file) comes from `--manifest` or `D1_MANIFEST`; there is
no default. Index to node: `activities.tsv` hash -> `DestinyActivityBundleDefinition.activityHashes` -> the
book node that lists the bundle. Node positions are canvas coordinates (a 1920x1080 authoring canvas is a
guess). Screen position = `(canvas - offset) * scale` per book. Planet-button positions, the map scroll and
zoom, the cursor speed and the button positions are not in data: they live in `calibration-56578.json`, all
null until measured.

An activity with no node of its own but a same-name playlist activity on a node is reported as
"launched via playlist"; one with neither is "not on the map". Stacked nodes (several activities on one
node) plan "select node, then cycle cards", marked UNVERIFIED (the cycle key is unknown).

Closed loop: `--execute` reads the node-state byte (read-only memory attach, the method of
`lab/tower-route/probe-director-readonly.py`; needs `state_row` in the calibration) and refuses hidden or
locked nodes; each step saves a frame (`--frames-dir` or `D1_DIRECTOR_FRAMES`) to check before the next;
`--stop-after K` runs one step at a time; LAUNCH is pressed only with `--launch`. Steps that need an
uncalibrated value stop unless `--force-uncalibrated`.

## Calibrating a book

In the lab, with the Director open on the book's map, hover two nodes that differ on both axes (a far
left-top one and a far right-bottom one), read the cursor's screen position in a saved frame, then:

```sh
python lab/director/director_launch.py --manifest <world_en.sqlite> --calibrate --book <hash> \
    --hover <nodeA>:<x>,<y> --hover <nodeB>:<x>,<y> --write
```

Record per book: the two node indices and screen positions, the map scroll/zoom state (check a third node
as a control), the planet's star-map button position, the node-state row (`state_row`, the destination row of
`*(eboot + 0x26BC830) + 0x5E8 + row * 0x4C`), and for the whole file the frame size, cursor speed (hold a
key for a known ms, measure px), cursor start, SET DESTINATION and LAUNCH positions, and the card-cycle key.
