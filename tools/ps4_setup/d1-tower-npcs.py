#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Build a Tower record list that places the characters of all three Tower areas (56578).

DIAGNOSTIC STAND-IN, not the original servers' values.

The hand list `mission/sensor-clients-city_tower_default1-squads.txt` gives a member count to the 15
squads of Tower North only (record group 0x8d3f1166), so the Gunsmith, Cryptarch, Postmaster,
Vanguard and the other vendors and civilians (each a squad the server has to place) never appear.
The generated world table `worlds/bundles.tsv` lists the records of the other two areas: bundle
0x80c7a31a (group 0x8cc31436, plaza and underwatch, 18 squads) and bundle 0x80c7a2ee (group
0x19d43443, hangar, 16 squads). This tool appends those records to the hand list and gives every
new squad the record tail the Tower North squads have: one member wanted in the first two variants,
generation 2, no encounter. Which variant of a vendor stands where is a guess. The values should come
from a live Tower capture; until then this is the stand-in.

--world-table OUT also writes a copy of `mission/world-table-tower.txt` whose Tower rows name the new
list (the list's file name, so keep both files in one folder). Serve it with
D1_AH_SENSOR_AUTHORITY=3,1,0 in the Tower sessions.

Ported from New-TowerNpcList.ps1 by xpbeats00-sudo (Platinum Banner), used with the owner's approval;
the logic and the output are the same.

  d1-tower-npcs.py --out LIST [--world-table OUT] [--fixtures DIR] [--bundles 0x80c7a31a,0x80c7a2ee]
"""
import argparse
import re
import sys
from pathlib import Path

HAND = 'mission/sensor-clients-city_tower_default1-squads.txt'
TABLE = 'worlds/bundles.tsv'
WORLD_TABLE = 'mission/world-table-tower.txt'
DEFAULT_BUNDLES = ('0x80c7a31a', '0x80c7a2ee')
NORTH_GROUP = '0x8d3f1166'
HEX = r'0x[0-9a-fA-F]+'
RECORD = re.compile(rf'^({HEX}) ({HEX}) (\d+) ', re.I)
TAIL = re.compile(rf'^{NORTH_GROUP} 0x1 \d+ 1 1 ({HEX} [0-9a-f]+)$', re.I)


def read_lines(path):
    lines = Path(path).read_text(encoding='utf-8').replace('\r\n', '\n').split('\n')
    if lines and lines[-1] == '':
        lines.pop()
    return lines


def build(hand_lines, table_lines, bundles=DEFAULT_BUNDLES):
    """Return (lines, records added, squads added, source name for errors is the caller's)."""
    wanted = {b.lower() for b in bundles}
    lines = []
    have = set()
    tail = None
    for l in hand_lines:
        lines.append(l)
        m = RECORD.match(l)
        if m:
            have.add(f'{m.group(1).lower()} {int(m.group(2), 16)} {m.group(3)}')
            if tail is None:
                t = TAIL.match(l)
                if t:
                    tail = t.group(1)
    if tail is None:
        raise ValueError("No Tower North squad record was found in the hand list (the list changed?)")
    added = squads = 0
    for row in table_lines:
        f = row.split('\t')
        if len(f) < 4 or f[0].lower() not in wanted:
            continue
        group = f[1].lower()
        lines.append(f'# Platinum Banner: bundle {f[0]} (group {group}, bubble {f[2]}) from worlds/bundles.tsv; '
                     "squads given upstream's Tower North record (DIAGNOSTIC STAND-IN, not the original servers' values)")
        for rec in (r for r in f[3].split(' ') if r):
            p = rec.split(':')
            if len(p) != 3 or len(p[2]) != 2:
                raise ValueError(f"Unexpected record '{rec}' in the world table")
            key = f'{group} {p[0]} {p[1]}'
            if key in have:
                continue
            have.add(key)
            line = f'{group} 0x{int(p[0]):x} {p[1]} {p[2][0]} {p[2][1]}'
            if int(p[0]) == 1:
                line += f' {tail}'
                squads += 1
            lines.append(line)
            added += 1
    return lines, added, squads


def retarget_world_table(text, new_name):
    hand = Path(HAND).name
    if hand not in text:
        raise ValueError("The Tower rows were not found in the world table (the table changed?)")
    return text.replace(hand, new_name)


def write_lines(path, lines):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(''.join(l + '\n' for l in lines), encoding='utf-8', newline='')


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--out', required=True, help='the extended Tower list to write')
    ap.add_argument('--world-table', metavar='OUT', help='also write world-table-tower.txt naming the new list')
    ap.add_argument('--fixtures', default=str(Path(__file__).resolve().parents[2] / 'ps4/fixtures/56578'))
    ap.add_argument('--bundles', default=','.join(DEFAULT_BUNDLES), help='bundle tags to append, comma separated')
    a = ap.parse_args(argv)
    fx = Path(a.fixtures)
    hand = read_lines(fx / HAND)
    bundles = [b for b in a.bundles.split(',') if b and b != 'none']
    lines, added, squads = build(hand, read_lines(fx / TABLE), bundles)
    write_lines(a.out, lines)
    n = sum(1 for l in hand if not l.startswith('#'))
    print(f'Tower list: {added} records added ({squads} squads) to the hand list of {n}; written to {a.out}')
    if a.world_table:
        text = (fx / WORLD_TABLE).read_text(encoding='utf-8')
        Path(a.world_table).parent.mkdir(parents=True, exist_ok=True)
        Path(a.world_table).write_text(retarget_world_table(text, Path(a.out).name), encoding='utf-8', newline='')
        print(f'World table: Tower rows name {Path(a.out).name}; written to {a.world_table}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
