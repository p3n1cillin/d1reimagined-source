# SPDX-License-Identifier: GPL-2.0-or-later
# ADDRESS PROVENANCE: every eboot address, offset and code site in this file is for build 56578 (the 01.33 eboot).
# Source: unverified. The PR (Broadcastsage #809) names no Ghidra export or capture; the author reports reading
# them from the client's code in one live lab session. Re-derive before trusting them (see README.md).
"""Move your Guardian next to a squad member (body lab: `go [row]`, and automatically after `t`).

A port of d1reimagined's own "Teleport forward" (shadPS4 fork, src/core/d1_teleport.cpp, build 56578; lab-confirmed
10 Dec 2026): the local player's unit -> transform entry (+0xC0 local, +0xE0 world) and its physics rigid body
(+0x1C0 position, +0x230 velocity) are moved together; either alone is undone by the game within milliseconds.
Only your own Guardian is written.
"""
import math, struct

PLAYER_POOL, OBJECT_TABLE = 0x273EA80, 0x26897F0  # 56578 eboot address, unverified (no source in #809)
TRANSFORM_BASE, TRANSFORM_STRIDE, BODY_HANDLES = 0x2692228, 0x2692230, 0x2647B88  # 56578 eboot address, unverified (no source in #809)


def _object(p, base, handle):
    table = base + OBJECT_TABLE
    entries, stride = p.u(table + 8, 'Q'), p.u(table + 0x10, 'I')
    mask = p.u(table + 0x28, 'i') & 0xFFFFFFFFFFFFFFFF
    if stride != 32:
        raise OSError('object table layout changed')
    entry = entries + (handle & 0x1FFF) * stride
    o = (entry - (mask & p.u(entry + 8, 'Q'))) & 0xFFFFFFFFFFFFFFFF
    if o == 0 or p.u(o + 0x24, 'I') != handle:
        raise OSError('stale object handle')
    return o


def _vec(p, a):
    return struct.unpack('<3f', p.read(a, 12))


def player_body(game):
    """(transform entry, rigid body, position) of your Guardian."""
    p, base = game.p, game.base
    data = p.u(p.u(base + PLAYER_POOL, 'Q') + 8, 'Q')
    uh = p.u(data + 0x644, 'I')
    if uh in (0, 0xFFFFFFFF):
        raise OSError('no player unit (loading?)')
    unit = _object(p, base, uh)
    th = p.u(unit + 0x2C, 'I')
    T = p.u(base + TRANSFORM_BASE, 'Q') + (th & 0x1FFF) * p.u(base + TRANSFORM_STRIDE, 'I')
    peh = p.u(p.u(base + BODY_HANDLES, 'Q') + (th & 0x1FFF) * 4, 'I')
    pe = _object(p, base, peh)
    if p.u(pe + 0x2C, 'I') != th or p.read(pe + 0x220, 1) != b'\0':
        raise OSError('physics entry invalid')
    ents, idx, count = p.u(pe + 0x180, 'Q'), p.u(pe + 0x1F0, 'i'), p.u(pe + 0x188, 'i')
    if not ents or not 0 <= idx < count:
        raise OSError('rigid body invalid')
    rb = p.u(ents + 0x20 + idx * 0x40, 'Q')
    return T, rb, _vec(p, rb + 0x1C0)


def move_player_to(game, target, back=4.0):
    """Put your Guardian `back` metres from target (x, y, z), on the side you are coming from."""
    p = game.p
    T, rb, here = player_body(game)
    dx, dy = here[0] - target[0], here[1] - target[1]
    dist = math.hypot(dx, dy) or 1.0
    goal = (target[0] + dx / dist * back, target[1] + dy / dist * back, target[2] + 0.5)
    d = tuple(goal[i] - here[i] for i in range(3))
    for a in (rb + 0x1C0, T + 0xC0, T + 0xE0):
        v = _vec(p, a)
        p.write(a, struct.pack('<3f', v[0] + d[0], v[1] + d[1], v[2] + d[2]))
    p.write(rb + 0x230, struct.pack('<3f', 0.0, 0.0, 0.0))
    return here, goal


def members_with_bodies(game, row=None):
    snap = game.snapshot()
    if 'unavailable' in snap:
        raise OSError(snap['unavailable'])
    out = []
    for r in snap.get('squads', []):
        if row is not None and r['index'] != row:
            continue
        for m in r.get('members', []):
            for part in m.get('parts', []):
                out.append((r['index'], m, part['position']))
                break
    return out


def go(game, row=3):
    found = members_with_bodies(game, row)
    if not found:
        return f'no member with a body in squad row {row}'
    idx, m, pos = found[-1]
    here, goal = move_player_to(game, pos)
    return (f'moved you from ({here[0]:.0f},{here[1]:.0f},{here[2]:.0f}) to 4 m from row {idx} member '
            f'{m.get("member_handle", 0):#x} at ({pos[0]:.0f},{pos[1]:.0f},{pos[2]:.0f})')


def probe_row(game, row=3):
    """Definition and component tags of every member of a squad row that has a body (read-only)."""
    p, base, tr = game.p, game.base, game.tracker
    out = []
    for idx, m, pos in members_with_bodies(game, row):
        th = m.get('transform_handle')
        t = base + 0x2692220
        ent = p.u(t + 8, 'Q') + (th & 0x1FFF) * p.u(t + 16, 'I')
        root = tr.resolve(p.u(ent + 0x54, 'I'))
        comps = [f'{p.u(root + off, "I"):#010x}' for off in tr.component_offsets(root)]
        out.append({'row': idx, 'member': f'{m["member_handle"]:#x}', 'definition': f'{p.u(root + 8, "I"):#010x}',
                    'position': [round(v, 2) for v in pos], 'components': comps,
                    'guardian_parts': [c for c in comps if c.startswith('0x80a') or c.startswith('0x80ad')]})
    return out


def dump_row(game, row=3):
    """Every member of a squad row, body or not: definition and all component tags (read-only). For bots the
    squad reader cannot place ('no supported physical component')."""
    import d1_squad_tracking as st
    p, base, tr = game.p, game.base, game.tracker
    content = tr.content()[1]
    start, count = struct.unpack('<hh', p.read(content + 0x2BD1C + 4, 4))
    out = []
    for j in range(count):
        dx = p.u(content + 0x2A51C + 2 * (start + j), 'H')
        rec = content + 0x510 + dx * 0x38
        comp = tr.resolve(p.u(rec + 16, 'I')) + p.u(rec + 24, 'Q')
        h, kind, index = struct.unpack('<IBxh', p.read(tr.resolve(p.u(comp + 0x1A8, 'I')), 8))
        if index != row:
            continue
        n = p.u(comp + 0x278, 'i')
        pairs = p.read(comp + 0x27C, n * 8) if n else b''
        for i in range(n):
            item = {'row': index, 'pair': i}
            try:
                handle = tr.pair(pairs[i * 8:(i + 1) * 8])
                table = base + st.MEMBER_TABLE
                ent = p.u(table + 8, 'Q') + (handle & 0x1FFF) * p.u(table + 16, 'I')
                transform = p.u(ent + 0x3C, 'I')
                item.update(member=f'{handle:#x}', transform=f'{transform:#x}')
                t = base + st.ENTITY_TABLE
                entity = p.u(t + 8, 'Q') + (transform & 0x1FFF) * p.u(t + 16, 'I')
                root = tr.resolve(p.u(entity + 0x54, 'I'))
                item['definition'] = f'{p.u(root + 8, "I"):#010x}'
                comps = []
                for off in tr.component_offsets(root):
                    tag = p.u(root + off, 'I')
                    c = {'tag': f'{tag:#010x}', 'at': f'{off:#x}'}
                    if tag in (0x80A7F1D9, 0x809DCEF6, 0x80AD27B4, 0x809DE137):
                        c['self+0x24'] = f'{p.u(root + off + 0x24, "I"):#x}'
                        c['entity+0x2c'] = f'{p.u(root + off + 0x2C, "I"):#x}'
                        c['pos+0x1a0'] = [round(v, 2) for v in struct.unpack('<3f', p.read(root + off + 0x1A0, 12))]
                    comps.append(c)
                item['components'] = comps
            except Exception as exc:  # noqa: BLE001
                item['error'] = str(exc)
            out.append(item)
    return out
