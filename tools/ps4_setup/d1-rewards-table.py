#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""d1-rewards-table.py - fill ps4/fixtures/56578/progression/activity-rewards.tsv for every story mission and strike.

    python -I d1-rewards-table.py [--check]

Reads only committed files (no private input):
  * ps4/d1-server/crates/d1-responder/data/social/activities.tsv: per activity index, its level and its
    completion flag's kind and sub, taken from the client's own unlock-flag table (d1-social-tables.py);
  * ps4/fixtures/56578/progression/progression-curves.tsv: the character_level and character_prestige steps.
Rows 164 and 165 (hand-sourced, with their notes) are kept verbatim; every other row below the header is
regenerated. --check exits 1 when the committed file differs from what this would write.

Sourced: `subs` = the activity's own completion flag, kind 3, sub N set to 2 (flag row/sub from the client's table).
Stand-in: `xp`. Bungie's manifest names an "XP Bonus" reward on these activities with value 0 (so no amount), and
the client holds none; the original servers computed it. The stand-in rule is the one A Guardian Rises' 900 follows:
one character level's XP at the activity's level (curve step L = XP from level L to L+1; 40 and above, one
character_prestige step). It is ours until a source turns up.
"""
import argparse
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(REPO, 'ps4', 'fixtures', '56578', 'progression', 'activity-rewards.tsv')
ACTS = os.path.join(REPO, 'ps4', 'd1-server', 'crates', 'd1-responder', 'data', 'social', 'activities.tsv')
CURVES = os.path.join(REPO, 'ps4', 'fixtures', '56578', 'progression', 'progression-curves.tsv')

KEEP = (164, 165)
# 56578 story missions and vanilla strikes that have scripts (by activity index, from activities.txt).
ACTIVITIES = [166, 168, 170, 172, 207, 214, 216, 220, 223, 241,   # Earth
              174, 176, 180,                                       # Moon
              184, 193, 218,                                       # Venus
              196, 200, 202, 204,                                  # Mars
              78, 82, 83, 84, 85]                                  # strikes
HEADER_END = 'activity\tname\t'


def tsv(path):
    return [l.rstrip('\n').split('\t') for l in open(path, encoding='utf-8') if l.strip() and not l.startswith('#')]


def curve(name):
    for r in tsv(CURVES)[1:]:
        if r[1] == name:
            return [int(x) for x in r[5].split(',')]
    sys.exit(f'no curve {name}')


def stand_in_xp(level, levels, prestige):
    return levels[level] if level < len(levels) else prestige[0]


def build():
    text = open(OUT, encoding='utf-8').read().splitlines()
    head = []
    for line in text:
        if line.startswith(HEADER_END):
            head.append(line)
            break
        head.append(line)
    kept = {int(l.split('\t')[0]): l for l in text if l and not l.startswith('#') and l.split('\t')[0].isdigit()
            and int(l.split('\t')[0]) in KEEP}
    acts = {int(r[0]): r for r in tsv(ACTS)[1:]}
    levels, prestige = curve('character_level'), curve('character_prestige')
    rows = [kept[a] for a in KEEP]
    for a in ACTIVITIES:
        r = acts[a]
        level, row, kind, sub, type_name, name = int(r[2]), int(r[6]), int(r[7]), int(r[8]), r[11], r[12]
        if kind != 3 or sub < 0:
            sys.exit(f'activity {a} has no profile completion flag')
        xp = stand_in_xp(level, levels, prestige)
        src = (f'sub {sub} = flag row {row}, the {type_name.lower()}\'s own completion flag in the client\'s unlock-flag table '
               f'(social/activities.tsv; d1-profile-completions.py sets subs); xp {xp} stand-in: one character level at the '
               f'activity\'s level {level} (the manifest names an "XP Bonus" with no amount; see the header)')
        rows.append('\t'.join([str(a), name, f'{sub}=2', str(xp), '-', '-', '-', 'stand-in', src]))
    return '\n'.join(head + rows) + '\n'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    new = build()
    old = open(OUT, encoding='utf-8', newline='').read().replace('\r\n', '\n')
    if a.check:
        sys.exit(0 if new == old else 1)
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write(new)
    print(f'wrote {OUT}')


if __name__ == '__main__':
    main()
