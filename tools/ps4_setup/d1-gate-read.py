#!/usr/bin/env python3
# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
"""Read a d1-watchwrite.py exec log (JSON lines) taken with exec 0x547F78/0x28CFE0/0x28E590 and peek 'rdi+(rsi&0xffff)'.
Prints: VERDICT <al> (the permissions predicate at 0x547f78), A/B/C bytes, and the flags read by the gate's own
requirement expressions (VM entries returning to 0x267c49 = B list, 0x267a79 = C list) with their plane byte.
Then MISSING = flags the gate read as unset, SET / CLEAR = the flags of the expression a failing list stopped
on (each list is an AND that stops at its first false expression; serve SET, keep CLEAR clear, re-probe).
Usage: d1-gate-read.py LOG.jsonl

Take the log with: d1-watchwrite.py --exec 0x547F78 --exec 0x28CFE0 --exec 0x28E590 --exec 0x7A91F4
  --peek "rbp-0x30!" --peek "rdi+(rsi&0xffff)" --out LOG.jsonl, attached at setup:activity_session_creation
(build 56578 addresses; notes/ps4-56578-permission-gate-2026-12-04.md)."""
import json, sys
ev = [json.loads(l) for l in open(sys.argv[1], encoding='utf-8') if l.strip()]
ev = [e for e in ev if e.get('event') == 'exec']
verdicts = [i for i, e in enumerate(ev) if e['rip_img'] == '0x547f78']
if not verdicts:
    print('VERDICT none'); print('MISSING'); sys.exit(0)
v = verdicts[0]
tid = ev[v]['tid']
peek = ev[v].get('peek', {}).get('rbp-0x30!', '')
abc = ''
if ':' in peek:
    b = bytes.fromhex(peek.split(':', 1)[1])
    abc = f'A={b[7]} B={b[5]} C={b[6]}'
print(f'VERDICT {ev[v]["al"]} {abc} (hit {v} of {len(ev)}, tid {tid}, verdict hits {len(verdicts)})')
# walk back from the verdict to the first gate VM entry on the same thread
start = v
for i in range(v - 1, -1, -1):
    e = ev[i]
    if e['tid'] != tid:
        continue
    if e['rip_img'] == '0x547f78':
        break
    if e['rip_img'] == '0x28e590' and len(e['stack_img']) > 1 and e['stack_img'][1] in ('0x267c49', '0x267a79'):
        start = i
# Each requirement list (B, C) is an AND that stops at its first false expression: every expression
# before the last one read evaluated true; in a failing list the last one read is the false one, so its
# flags must flip (unset -> SET, set -> CLEAR). Single-flag expressions are assumed (what was seen).
lists = {'B': [], 'C': []}
cur = None
for e in ev[start:v]:
    if e['tid'] != tid:
        continue
    if e['rip_img'] == '0x28e590':
        st = e['stack_img']
        cur = 'B' if len(st) > 1 and st[1] == '0x267c49' else 'C' if len(st) > 1 and st[1] == '0x267a79' else None
        if cur:
            lists[cur].append([])
            print(f'  expr {cur} @{e["rsi"]}')
    elif e['rip_img'] == '0x28cfe0' and cur:
        idx = int(e['rsi'], 16) & 0xFFFF
        raw = e.get('peek', {}).get('rdi+(rsi&0xffff)', '0x0')
        try:
            byte = int(raw, 16) & 0xFF
        except ValueError:
            byte = -1
        print(f'    flag {idx} = {byte}')
        lists[cur][-1].append((idx, byte))
abcb = {}
if ':' in peek:
    b = bytes.fromhex(peek.split(':', 1)[1]); abcb = {'B': b[5], 'C': b[6]}
want_set, want_clear, missing = [], [], []
for name, exprs in lists.items():
    for ex in exprs:
        for idx, byte in ex:
            if byte != 2 and idx not in missing:
                missing.append(idx)
    if abcb.get(name, 1) == 0 and exprs:
        for idx, byte in exprs[-1]:
            (want_clear if byte == 2 else want_set).append(idx)
uniq = lambda xs: [x for i, x in enumerate(xs) if x not in xs[:i]]
print('MISSING ' + ','.join(str(x) for x in missing))
print('SET ' + ','.join(str(x) for x in uniq(want_set)))
print('CLEAR ' + ','.join(str(x) for x in uniq(want_clear)))
