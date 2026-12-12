# SPDX-License-Identifier: GPL-2.0-or-later
# ADDRESS PROVENANCE: every eboot address, offset and code site in this file is for build 56578 (the 01.33 eboot).
# Source: unverified. The PR (Broadcastsage #809) names no Ghidra export or capture; the author reports reading
# them from the client's code in one live lab session. Re-derive before trusting them (see README.md).
"""Find the fire input (crucible-bots): hold one flag bit of the bot's action (+4) at a time while the bot aims at
player 0, and diff player 0's unit object/record for floats that drop (shield/health) and the bot's own record for
fields that change only under that bit (ammo, weapon state).

The action's +4 flags become the unit control flags at unit record +0xB0 (0x9166C7 -> 0x734510 -> r12+0xB0);
0x916608 masks out 0x2 and 0x700000 before that, and 0x10 is jump, so those are skipped.
Result: bodylab/fire-test.json
"""
import json, math, os, struct, time
import actions, goto, phantom

HERE = os.path.dirname(os.path.abspath(__file__))
SKIP = {1, 4, 20, 21, 22}


def snap(game, index):
    p, base = game.p, game.base
    u, uh = actions.unit_record(game, index)
    o = goto._object(p, base, uh)
    return p.read(o, 0x1000), p.read(u, 0x1000)


def floats(b):
    return struct.unpack('<%df' % (len(b) // 4), b)


def drops(a, b):
    out = []
    fa, fb = floats(a), floats(b)
    for k, (x, y) in enumerate(zip(fa, fb)):
        if x == x and y == y and 0.001 < abs(x) < 100000 and y < x - abs(x) * 0.005:
            out.append((k * 4, round(x, 3), round(y, 3)))
    return out


def changed(a, b):
    ia = struct.unpack('<%dI' % (len(a) // 4), a)
    ib = struct.unpack('<%dI' % (len(b) // 4), b)
    return {k * 4 for k, (x, y) in enumerate(zip(ia, ib)) if x != y}


def run(game, bot, say, hold=3.0, bits=None):
    a = actions.Actions(game, bot)
    a.install()
    res = {'bot': bot, 'tests': []}

    def aim():
        me, him = actions.pose(game, bot), actions.pose(game, 0)
        if not me or not him:
            return None
        dx, dy, dz = (him[0][k] - me[0][k] for k in range(3))
        d = math.hypot(dx, dy)
        return math.atan2(dy, dx), math.atan2(dz + 0.3, max(d, 0.5)), d

    def hold_bit(flag):
        t_end = time.time() + hold
        dist = None
        while time.time() < t_end:
            g = aim()
            if not g:
                return None
            yaw, pitch, dist = g
            over = [(0x08, yaw), (0x0C, pitch), (0x20, 0.0), (0x24, 0.0), (0x70, 0.0)]
            if flag is not None:
                base_flags = struct.unpack('<I', a.action(0)[4:8])[0]
                over.append((0x04, base_flags | flag))
            a.on(over)
            time.sleep(0.15)
        return dist

    try:
        hold_bit(None)                       # face him first
        p0a, b0a = snap(game, 0), snap(game, bot)
        hold_bit(None)
        p0b, b0b = snap(game, 0), snap(game, bot)
        noise_bot = changed(b0a[0], b0b[0]) | {0x1000 + x for x in changed(b0a[1], b0b[1])}
        noise_p0 = {d[0] for d in drops(p0a[0], p0b[0])} | {0x1000 + d[0] for d in drops(p0a[1], p0b[1])}
        res['noise_bot'] = len(noise_bot)
        res['noise_p0'] = sorted(noise_p0)
        say(f'  fire: baseline noise bot {len(noise_bot)} words, p0 drops {len(noise_p0)}')
        for k in (bits if bits is not None else [k for k in range(32) if k not in SKIP]):
            flag = 1 << k
            pa, ba = snap(game, 0), snap(game, bot)
            dist = hold_bit(flag)
            if dist is None:
                res['tests'].append({'bit': k, 'error': 'no body'})
                say(f'  fire: bit {k}: no body; stopping')
                break
            pb, bb = snap(game, 0), snap(game, bot)
            hold_bit(None)                   # release between bits
            dr = [d for d in drops(pa[0], pb[0]) if d[0] not in noise_p0] + \
                 [(0x1000 + d[0], d[1], d[2]) for d in drops(pa[1], pb[1]) if 0x1000 + d[0] not in noise_p0]
            ch = (changed(ba[0], bb[0]) | {0x1000 + x for x in changed(ba[1], bb[1])}) - noise_bot
            r = {'bit': k, 'flag': hex(flag), 'dist': round(dist, 1), 'p0_drops': dr[:20], 'bot_changed': sorted(ch)[:40],
                 'n_bot_changed': len(ch)}
            res['tests'].append(r)
            say(f'  fire: bit {k:2d} ({flag:#x}) dist {dist:.1f}: p0 drops {len(dr)} {dr[:3]} | bot fields {len(ch)}')
            if k in (0, 2, 3, 5, 6, 7, 8, 9):
                try:
                    import shot
                    shot.save(os.path.join(HERE, f'shot-fire-{k}.bmp'))
                except Exception:  # noqa: BLE001
                    pass
    finally:
        a.uninstall()
        json.dump(res, open(os.path.join(HERE, 'fire-test.json'), 'w'), indent=1)
    return res


def visual(game, bot, say, hold=3.0):
    """Turn player 0 (the camera) toward the bot, make the bot aim at player 0, then hold each trigger candidate
    and screenshot mid-hold: none / +0x30 primary_trigger / +0x34 secondary_trigger / both. shot-trig-*.bmp"""
    import shot
    a = actions.Actions(game, [0, bot])
    a.install()
    out = []
    try:
        for tag, extra in (('none', []), ('30', [(0x30, 1.0)]), ('34', [(0x34, 1.0)]), ('none2', []),
                           ('30b', [(0x30, 1.0)])):
            t_end, shot_at, shot_done = time.time() + hold, time.time() + hold * 0.6, False
            while time.time() < t_end:
                me, him = actions.pose(game, bot), actions.pose(game, 0)
                if not me or not him:
                    say('  trig: lost a body; stopping')
                    return out
                dx, dy, dz = (him[0][k] - me[0][k] for k in range(3))
                d = math.hypot(dx, dy)
                a.set(0, [(0x08, math.atan2(-dy, -dx)), (0x0C, math.atan2(-dz, max(d, 0.5))), (0x20, 0.0), (0x24, 0.0),
                          (0x70, 0.0), (0x30, 0.0)])
                a.set(bot, [(0x08, math.atan2(dy, dx)), (0x0C, math.atan2(dz + 0.3, max(d, 0.5))), (0x20, 0.0),
                            (0x24, 0.0), (0x70, 0.0), (0x30, 0.0), (0x34, 0.0)] + extra)
                a.p.write(a.data, b'\x01')
                if not shot_done and time.time() >= shot_at:
                    shot.save(os.path.join(HERE, f'shot-trig-{tag}.bmp'))
                    shot_done = True
                time.sleep(0.12)
            out.append({'tag': tag, 'dist': round(d, 1), 'bot_pos': [round(v, 2) for v in me[0]]})
            say(f'  trig: {tag} held {hold}s at {d:.1f} m (shot-trig-{tag}.bmp)')
    finally:
        a.uninstall()
    return out


def owned_objects(game, index):
    """Object handles found in the bot's unit object / record (weapons, equipment): {handle: address}."""
    p, base = game.p, game.base
    u, uh = actions.unit_record(game, index)
    o = goto._object(p, base, uh)
    found = {}
    for blk in (p.read(o, 0x1000), p.read(u, 0x1000)):
        for (h,) in struct.iter_unpack('<I', blk):
            if h in (0, 0xFFFFFFFF, uh) or h in found or (h >> 16) == 0:
                continue
            try:
                found[h] = goto._object(p, base, h)
            except OSError:
                pass
    return found


def trigdiff(game, bot, say, hold=3.0):
    """Does +0x30 fire? Hold trigger 0 twice (noise), then 1.0, and diff every object the bot owns for small
    integers that go DOWN only under the trigger (rounds in the magazine). Result in bodylab/trig-diff.json."""
    a = actions.Actions(game, bot)
    a.install()
    res = {'bot': bot}
    try:
        objs = owned_objects(game, bot)
        res['objects'] = {hex(h): hex(addr) for h, addr in objs.items()}
        say(f'  trigdiff: {len(objs)} owned objects {list(res["objects"])[:8]}')

        def snapall():
            out = {}
            for h, addr in objs.items():
                try:
                    out[h] = game.p.read(addr, 0x800)
                except OSError:
                    pass
            return out

        def hold_for(trig):
            t_end = time.time() + hold
            while time.time() < t_end:
                a.on([(0x20, 0.0), (0x24, 0.0), (0x70, 0.0), (0x30, trig)])
                time.sleep(0.15)

        def downs(s0, s1):
            d = {}
            for h in s0:
                if h not in s1:
                    continue
                i0 = struct.unpack('<512i', s0[h])
                i1 = struct.unpack('<512i', s1[h])
                f0 = struct.unpack('<512f', s0[h])
                f1 = struct.unpack('<512f', s1[h])
                for k in range(512):
                    if 0 < i0[k] <= 1000 and i0[k] > i1[k] >= 0:
                        d[(h, k * 4, 'i')] = (i0[k], i1[k])
                    elif f0[k] == f0[k] and f1[k] == f1[k] and 0 < f0[k] <= 1000 and f1[k] < f0[k] - 0.5 \
                            and f0[k] == int(f0[k]):
                        d[(h, k * 4, 'f')] = (f0[k], f1[k])
            return d
        s0 = snapall(); hold_for(0.0); s1 = snapall(); hold_for(0.0); s2 = snapall()
        noise = set(downs(s0, s1)) | set(downs(s1, s2))
        hold_for(1.0); s3 = snapall()
        hits = {k: v for k, v in downs(s2, s3).items() if k not in noise}
        res['trigger_downs'] = [[hex(h), hex(off), t, v] for (h, off, t), v in hits.items()]
        say(f'  trigdiff: under +0x30=1.0: {res["trigger_downs"][:10]} (noise {len(noise)})')
        hold_for(0.0); s4 = snapall(); hold_for(1.0); s5 = snapall()
        hits2 = {k: v for k, v in downs(s4, s5).items() if k not in noise}
        res['trigger_downs_2'] = [[hex(h), hex(off), t, v] for (h, off, t), v in hits2.items()]
        res['both'] = [list(map(str, k)) for k in set(hits) & set(hits2)]
        say(f'  trigdiff: again: {res["trigger_downs_2"][:10]}; in both: {res["both"][:10]}')
    finally:
        a.uninstall()
        json.dump(res, open(os.path.join(HERE, 'trig-diff.json'), 'w'), indent=1)
    return res


def trigdiff2(game, bot, say, pulls=3, hold=2.0, size=0x2000, off=0x30, held=()):
    """Sharper fire check: snapshot the bot's unit object, unit record and its OWN objects (handle index above its
    unit's, created with it), pull +0x30 `pulls` times with rests between, and keep words that change in every pull
    and in no rest. Result: bodylab/trig-diff2.json"""
    p, base = game.p, game.base
    a = actions.Actions(game, bot)
    a.install()
    res = {'bot': bot}
    try:
        u, uh = actions.unit_record(game, bot)
        regions = {'unit_obj': goto._object(p, base, uh), 'unit_rec': u}
        for h, addr in owned_objects(game, bot).items():
            if (h & 0x1FFF) > (uh & 0x1FFF):
                regions[hex(h)] = addr
        res['regions'] = {k: hex(v) for k, v in regions.items()}
        say(f'  trigdiff2: regions {list(regions)}')

        def snap():
            out = {}
            for k, addr in regions.items():
                try:
                    out[k] = struct.unpack('<%dI' % (size // 4), p.read(addr, size))
                except OSError:
                    pass
            return out

        def hold_for(trig):
            t_end = time.time() + hold
            while time.time() < t_end:
                if off == 4:      # the fire flag (+4 bit 0x800000, +0x70 = 1.0)
                    fl = struct.unpack('<I', a.action(0)[4:8])[0] & ~0x00800010
                    a.on([(0x20, 0.0), (0x24, 0.0), (0x70, 1.0), (0x04, fl | (0x00800000 if trig else 0))])
                else:
                    a.on([(0x20, 0.0), (0x24, 0.0), (0x70, 0.0)] + [(h, 1.0) for h in held] + [(off, trig)])
                time.sleep(0.12)

        def diff(s0, s1):
            return {(k, i * 4): (s0[k][i], s1[k][i]) for k in s0 if k in s1
                    for i in range(len(s0[k])) if s0[k][i] != s1[k][i]}
        rest_changes, pull_sets, pull_vals = set(), [], []
        prev = snap()
        for n in range(pulls):
            hold_for(0.0); r = snap(); rest_changes |= set(diff(prev, r))
            hold_for(1.0); q = snap(); d = diff(r, q); pull_sets.append(set(d)); pull_vals.append(d)
            prev = q
        hold_for(0.0); r = snap(); rest_changes |= set(diff(prev, r))
        every = set.intersection(*pull_sets) - rest_changes if pull_sets else set()
        some = set.union(*pull_sets) - rest_changes if pull_sets else set()

        def show(key):
            vals = []
            for d in pull_vals:
                if key in d:
                    x, y = d[key]
                    fx, fy = struct.unpack('<2f', struct.pack('<2I', x, y))
                    vals.append([x, y, round(fx, 4), round(fy, 4)])
            return [key[0], hex(key[1]), vals]
        res['every_pull'] = [show(k) for k in sorted(every)][:60]
        res['some_pull'] = [show(k) for k in sorted(some)][:120]
        res['n_rest'] = len(rest_changes)
        say(f'  trigdiff2 +{off:#x} (holding {[hex(h) for h in held]}): {len(every)} words change on every pull only, {len(some)} on some pull only '
            f'(rest noise {len(rest_changes)})')
        for row in res['every_pull'][:12]:
            say(f'    {row}')
    finally:
        a.uninstall()
        json.dump(res, open(os.path.join(HERE, f'trig-diff2-{off:x}' + ''.join(f'-h{h:x}' for h in held) + '.json'), 'w'), indent=1)
    return res


def teamprobe(game, say, size=0x1000):
    """Which unit bytes say 'friend or foe'? Compare player units (you + bots, all one side here) with enemy squad
    units (spawn a wave first: 's'). Keeps byte offsets where every player unit agrees, every enemy unit agrees,
    and the two differ. Result: bodylab/teamprobe.json"""
    p, base = game.p, game.base
    table = base + goto.OBJECT_TABLE
    entries, mask = p.u(table + 8, 'Q'), p.u(table + 0x28, 'i') & 0xFFFFFFFFFFFFFFFF
    by_transform = {}
    for i in range(0x2000):
        e = entries + i * 32
        try:
            o = (e - (mask & p.u(e + 8, 'Q'))) & 0xFFFFFFFFFFFFFFFF
            if not o:
                continue
            h = p.u(o + 0x24, 'I')
            if h & 0x1FFF != i:
                continue
            by_transform.setdefault(p.u(o + 0x2C, 'I'), []).append((h, o))
        except OSError:
            continue
    players = []
    for i in range(12):
        r = phantom.player0(game) + i * phantom.STRIDE
        uh = p.u(r + 0x644, 'I')
        if uh in (0, 0xFFFFFFFF):
            continue
        try:
            players.append((i, uh, goto._object(p, base, uh)))
        except OSError:
            pass
    enemies = []
    try:
        for row, m, pos in goto.members_with_bodies(game):
            th = m.get('transform_handle')
            for h, o in by_transform.get(th, []):
                enemies.append((row, h, o))
    except OSError as exc:
        say(f'  teamprobe: squads unreadable: {exc}')
    say(f'  teamprobe: {len(players)} player units, {len(enemies)} enemy units (object table {len(by_transform)} transforms)')
    res = {'players': [[i, hex(h), hex(o)] for i, h, o in players], 'enemies': [[r, hex(h), hex(o)] for r, h, o in enemies]}
    if players and enemies:
        P = [p.read(o, size) for _, _, o in players]
        E = [p.read(o, size) for _, _, o in enemies]
        cands = []
        for k in range(size):
            pv = {b[k] for b in P}
            ev = {b[k] for b in E}
            if len(pv) == 1 and len(ev) == 1 and pv != ev:
                cands.append([hex(k), pv.pop(), ev.pop()])
        res['byte_candidates'] = cands
        # unit records too (object -> [+0x68] -> record, where the control state lives)
        say(f'  teamprobe: {len(cands)} unit-object bytes split players/enemies: {cands[:24]}')
    json.dump(res, open(os.path.join(HERE, 'teamprobe.json'), 'w'), indent=1)
    return res


def fire_eye(game, bot, say, target=0, pulls=4, hold=2.5):
    """Bot aims at `target` from ITS OWN eye (+0xA0..+0xAC = bot position + 0.5 m ahead + 1.5 m up; the template
    carried player 0's camera) and pulls +0x30 in pulses. Diffs the target's unit object + record for floats that
    drop only while firing (shield / health) and screenshots mid-pull. Result: bodylab/fire-eye.json"""
    p, base = game.p, game.base
    a = actions.Actions(game, bot)
    a.install()
    res = {'bot': bot, 'target': target, 'pulls': []}

    # 09:41: you took damage from a bot, yet your unit object showed no drop -> shield / health live in another
    # object the unit points at; snapshot all of them (0x800 each, in a fixed order)
    hs, _ = handles_of(game, target)
    order = sorted(set(hs.values()))
    res['objects'] = [hex(h) for h in order]

    def tsnap():
        u, uh = actions.unit_record(game, target)
        o = goto._object(p, base, uh)
        blob = p.read(o, 0x1000) + p.read(u, 0x1000)
        for h in order:
            try:
                blob += p.read(goto._object(p, base, h), 0x800)
            except OSError:
                blob += bytes(0x800)
        return blob

    def hold_for(trig, secs):
        t_end = time.time() + secs
        d = None
        while time.time() < t_end:
            me, him = actions.pose(game, bot), actions.pose(game, target)
            if not me or not him:
                return None
            dx, dy, dz = (him[0][k] - me[0][k] for k in range(3))
            d = math.hypot(dx, dy)
            yaw = math.atan2(dy, dx)
            ex, ey, ez = me[0][0] + 0.5 * math.cos(yaw), me[0][1] + 0.5 * math.sin(yaw), me[0][2] + 1.5
            pitch = math.atan2((him[0][2] + 1.2) - ez, max(d, 0.5))
            base_fl = struct.unpack('<I', a.action(0)[4:8])[0] & ~0x00800010
            a.on([(0x08, yaw), (0x0C, pitch), (0x20, 0.0), (0x24, 0.0), (0x70, 1.0),
                  (0x04, base_fl | (0x00800000 if trig else 0)),          # fire: +4 bit 0x800000 (+0x70 = 1.0)
                  (0xA0, ex), (0xA4, ey), (0xA8, ez), (0xAC, 1.0)])
            time.sleep(0.12)
        return d
    try:
        say(f'  fire_eye: ammo refill wrote {refill(game, bot)} words; {REFILL_LOG[-2:]}')
        hold_for(0.0, 2.0)
        s0 = tsnap(); hold_for(0.0, hold); s1 = tsnap()
        noise = {k for k, x, y in drops_all(s0, s1)}
        res['noise'] = len(noise)
        for n in range(pulls):
            a0 = tsnap()
            d = hold_for(1.0, hold)
            if d is None:
                res['pulls'].append({'n': n, 'error': 'lost a body (killed?)'})
                say(f'  fire_eye: pull {n}: lost a body (target killed?)')
                break
            a1 = tsnap()
            def where(k):
                if k < 0x2000:
                    return ('unit', hex(k))
                return (res['objects'][(k - 0x2000) // 0x800], hex((k - 0x2000) % 0x800))
            dr = [[where(k), x, y] for k, x, y in drops_all(a0, a1) if k not in noise]
            res['pulls'].append({'n': n, 'dist': round(d, 1), 'drops': dr[:30]})
            say(f'  fire_eye: pull {n} at {d:.1f} m: target drops {dr[:6]}')
            if n == 0:
                try:
                    import shot
                    shot.save(os.path.join(HERE, 'shot-fire-eye.bmp'))
                except Exception:  # noqa: BLE001
                    pass
            hold_for(0.0, 1.0)
    finally:
        a.uninstall()
        json.dump(res, open(os.path.join(HERE, 'fire-eye.json'), 'w'), indent=1)
    return res


def drops_all(a, b):
    fa = struct.unpack('<%df' % (len(a) // 4), a)
    fb = struct.unpack('<%df' % (len(b) // 4), b)
    out = []
    for k, (x, y) in enumerate(zip(fa, fb)):
        if x == x and y == y and 0.0005 < abs(x) < 100000 and y < x - abs(x) * 0.002:
            out.append((k * 4, round(x, 4), round(y, 4)))
    return out


def inventory(game, say, idxs=(0, 1, 2)):
    """Objects that point at each player's unit (children: weapons, armor, effects). For each player: the
    referring objects, the offset inside them that holds the unit handle, and their first header words.
    Result: bodylab/inventory.json"""
    p, base = game.p, game.base
    table = base + goto.OBJECT_TABLE
    entries, mask = p.u(table + 8, 'Q'), p.u(table + 0x28, 'i') & 0xFFFFFFFFFFFFFFFF
    objs = []
    for i in range(0x2000):
        e = entries + i * 32
        try:
            o = (e - (mask & p.u(e + 8, 'Q'))) & 0xFFFFFFFFFFFFFFFF
            if not o:
                continue
            h = p.u(o + 0x24, 'I')
            if h & 0x1FFF != i:
                continue
            objs.append((h, o, p.read(o, 0x200)))
        except OSError:
            continue
    res = {'n_objects': len(objs)}
    for idx in idxs:
        r = phantom.player0(game) + idx * phantom.STRIDE
        uh = p.u(r + 0x644, 'I')
        if uh in (0, 0xFFFFFFFF):
            res[str(idx)] = 'no body'
            continue
        key = struct.pack('<I', uh)
        kids = []
        for h, o, blk in objs:
            if h == uh:
                continue
            k = blk.find(key)
            offs = []
            while k != -1:
                if k % 4 == 0:
                    offs.append(hex(k))
                k = blk.find(key, k + 1)
            if offs:
                kids.append({'h': hex(h), 'offs': offs, 'hdr': blk[:0x30].hex()})
        res[str(idx)] = {'unit': hex(uh), 'children': kids}
        say(f'  inventory: player {idx} unit {uh:#x}: {len(kids)} objects point at it; offsets '
            f'{sorted({o for c in kids for o in c["offs"]})[:10]}')
    json.dump(res, open(os.path.join(HERE, 'inventory.json'), 'w'), indent=1)
    return res


def body_of(game, idx):
    """(transform entry, rigid body) of players[idx]'s body (goto.player_body for any player)."""
    p, base = game.p, game.base
    r = phantom.player0(game) + idx * phantom.STRIDE
    uh = p.u(r + 0x644, 'I')
    if uh in (0, 0xFFFFFFFF):
        raise OSError('no body')
    unit = goto._object(p, base, uh)
    th = p.u(unit + 0x2C, 'I')
    T = p.u(base + goto.TRANSFORM_BASE, 'Q') + (th & 0x1FFF) * p.u(base + goto.TRANSFORM_STRIDE, 'I')
    peh = p.u(p.u(base + goto.BODY_HANDLES, 'Q') + (th & 0x1FFF) * 4, 'I')
    pe = goto._object(p, base, peh)
    ents, k = p.u(pe + 0x180, 'Q'), p.u(pe + 0x1F0, 'i')
    rb = p.u(ents + 0x20 + k * 0x40, 'Q')
    return T, rb


def drop(game, idx, dz=-200.0):
    """Move players[idx]'s body dz metres (default: under the map, where the kill volume gets it)."""
    p = game.p
    T, rb = body_of(game, idx)
    for a in (rb + 0x1C0, T + 0xC0, T + 0xE0):
        v = goto._vec(p, a)
        p.write(a, struct.pack('<3f', v[0], v[1], v[2] + dz))


def native_respawn(game, bot, say, wait_dead=25, wait_back=45):
    """Kill a bot (drop it under the map), then hold its respawn bytes (action +0x34..+0x3B = 1; the game's own
    respawn path 0x414554 checks action[+0x34 + n] and reads the loadout at +0x80) and see whether the GAME brings
    it back. Result: bodylab/native-respawn.json"""
    p = game.p
    r = phantom.player0(game) + bot * phantom.STRIDE
    res = {'bot': bot, 'unit_before': hex(p.u(r + 0x644, 'I'))}
    try:
        drop(game, bot)
    except OSError as exc:
        res['drop_error'] = str(exc)
    t0 = time.time()
    while time.time() - t0 < wait_dead and actions.pose(game, bot):
        time.sleep(0.5)
    res['dead_after'] = round(time.time() - t0, 1)
    res['unit_dead'] = hex(p.u(r + 0x644, 'I'))
    say(f'  native_respawn: bot {bot} body gone after {res["dead_after"]} s (unit {res["unit_dead"]})')
    a = actions.Actions(game, bot)
    a.install()
    try:
        t1 = time.time()
        back = None
        while time.time() - t1 < wait_back:
            a.on([(0x34, 0x01010101), (0x38, 0x01010101), (0x20, 0.0), (0x24, 0.0), (0x70, 0.0)])
            back = actions.pose(game, bot)
            if back:
                break
            time.sleep(0.25)
        res['back_after'] = round(time.time() - t1, 1) if back else None
        res['unit_after'] = hex(p.u(r + 0x644, 'I'))
        res['rec_2900'] = p.read(r + 0x2900, 0x40).hex()
        say(f'  native_respawn: {"BACK after " + str(res["back_after"]) + " s" if back else "not back"}; '
            f'unit {res["unit_after"]} pos {back[0] if back else None}')
    finally:
        a.uninstall()
        json.dump(res, open(os.path.join(HERE, 'native-respawn.json'), 'w'), indent=1)
    return res


def handles_of(game, idx, size=0x2000):
    """{offset: handle} of live object handles inside players[idx]'s unit object and unit record."""
    p, base = game.p, game.base
    u, uh = actions.unit_record(game, idx)
    o = goto._object(p, base, uh)
    out = {}
    for tag, addr in (('obj', o), ('rec', u)):
        try:
            blk = p.read(addr, size)
        except OSError:
            continue
        for k, (h,) in enumerate(struct.iter_unpack('<I', blk)):
            if h in (0, 0xFFFFFFFF) or (h >> 16) == 0 or h == uh:
                continue
            try:
                goto._object(p, base, h)
            except OSError:
                continue
            out[f'{tag}+{k * 4:#x}'] = h
    return out, uh


def compare_handles(game, say, a=0, b=1):
    ha, ua = handles_of(game, a)
    hb, ub = handles_of(game, b)
    shared = sorted(set(ha.values()) & set(hb.values()))
    rows = []
    for off in sorted(set(ha) | set(hb), key=lambda s: (s[:3], int(s[4:], 16))):
        x, y = ha.get(off), hb.get(off)
        rows.append([off, hex(x) if x else None, hex(y) if y else None, 'SHARED' if x and x == y else ''])
    res = {'a': a, 'b': b, 'unit_a': hex(ua), 'unit_b': hex(ub), 'shared': [hex(h) for h in shared], 'rows': rows}
    say(f'  handles: player {a} {len(ha)}, player {b} {len(hb)}, shared {len(shared)}: {[hex(h) for h in shared][:12]}')
    for r_ in rows[:40]:
        say(f'    {r_}')
    json.dump(res, open(os.path.join(HERE, f'handles-{a}-{b}.json'), 'w'), indent=1)
    return res


def p0log(game, say, secs=30.0, every=0.05):
    """Player 0's action (update block slot 0) and his fire control (input record control 1) every `every` s,
    for finding the action field that fire sets (run with the R2 pad replay: bodylab/padreplay.on).
    Result: bodylab/p0log.json"""
    p, base = game.p, game.base
    rec = base + 0x273EFE0                  # player 0's input record (d1reimagined: 21 controls x 0x14)
    out = []
    t0 = time.time()
    while time.time() - t0 < secs:
        try:
            act = p.read(base + actions.UPDATE + 0x20, 0xE0)
            ctl = p.read(rec, 4 * 0x300)         # all four local input records (0x300 apart)
            out.append([round(time.time() - t0, 3), act.hex(), ctl.hex()])
        except OSError:
            pass
        time.sleep(every)
    json.dump(out, open(os.path.join(HERE, 'p0log.json'), 'w'))
    held = {}
    for _, _, c in out:
        cb = bytes.fromhex(c)
        for rr in range(4):
            for ci in range(21):
                if cb[rr * 0x300 + ci * 0x14 + 2]:
                    held[f'r{rr}c{ci}'] = held.get(f'r{rr}c{ci}', 0) + 1
    say(f'  p0log: {len(out)} samples; held controls (record r, control c: samples) {held}')
    return out


def teleport(game, idx, pos):
    """Put players[idx]'s body at pos (x, y, z)."""
    p = game.p
    T, rb = body_of(game, idx)
    here = goto._vec(p, rb + 0x1C0)
    d = [pos[k] - here[k] for k in range(3)]
    for a_ in (rb + 0x1C0, T + 0xC0, T + 0xE0):
        v = goto._vec(p, a_)
        p.write(a_, struct.pack('<3f', v[0] + d[0], v[1] + d[1], v[2] + d[2]))
    p.write(rb + 0x230, struct.pack('<3f', 0.0, 0.0, 0.0))


def showfire(game, bot, say, secs=4.0):
    """Bot 4 m in front of your camera, side-on, firing (+4 bit 0x800000, +0x70 = 1.0): screenshots
    shot-showfire-0..5.bmp, so a muzzle flash / tracer shows whether it really shoots."""
    import shot
    p, base = game.p, game.base
    yaw0 = struct.unpack('<f', p.read(base + actions.UPDATE + 0x20 + 0x08, 4))[0]     # your facing
    me = actions.pose(game, 0)[0]
    spot = (me[0] + 4.0 * math.cos(yaw0), me[1] + 4.0 * math.sin(yaw0), me[2] + 0.3)
    teleport(game, bot, spot)
    a = actions.Actions(game, bot)
    a.install()
    try:
        side = yaw0 + math.pi / 2
        t0, k = time.time(), 0
        while time.time() - t0 < secs:
            b = actions.pose(game, bot)
            if not b:
                say('  showfire: bot lost its body')
                break
            fl = struct.unpack('<I', a.action(0)[4:8])[0] & ~0x00800010
            firing = time.time() - t0 > 0.8
            a.on([(0x08, side), (0x0C, 0.0), (0x20, 0.0), (0x24, 0.0), (0x70, 1.0),
                  (0x04, fl | (0x00800000 if firing else 0)),
                  (0xA0, b[0][0]), (0xA4, b[0][1]), (0xA8, b[0][2] + 1.5), (0xAC, 1.0)])
            if firing and k < 6 and time.time() - t0 > 0.9 + k * 0.45:
                shot.save(os.path.join(HERE, f'shot-showfire-{k}.bmp'))
                k += 1
            time.sleep(0.08)
        say(f'  showfire: bot {bot} at {tuple(round(v, 1) for v in spot)} (your yaw {yaw0:.2f}); {k} shots taken')
    finally:
        a.uninstall()


def p0shoot(game, bot, say, secs=12.0, dist=5.0):
    """With the R2 pad replay on (bodylab/padreplay.on), put `bot` where YOUR crosshair points (your action:
    +0xA0 camera position, +0x08 yaw, +0x0C pitch) and diff its unit object + record while you shoot it: the
    floats that drop are its shield / health. Result: bodylab/p0shoot.json, screenshots shot-p0shoot-*.bmp"""
    import shot
    p, base = game.p, game.base
    act = p.read(base + actions.UPDATE + 0x20, 0xE0)
    yaw, pitch = struct.unpack_from('<2f', act, 0x08)
    cx, cy, cz = struct.unpack_from('<3f', act, 0xA0)
    spot = (cx + dist * math.cos(yaw) * math.cos(pitch), cy + dist * math.sin(yaw) * math.cos(pitch),
            cz + dist * math.sin(pitch) - 1.3)
    a = actions.Actions(game, bot)        # hold the bot still, facing you
    a.install()
    res = {'bot': bot, 'spot': spot, 'yaw': yaw, 'pitch': pitch, 'cam': (cx, cy, cz), 'samples': []}
    try:
        teleport(game, bot, spot)
        time.sleep(0.3)
        res['pose_after_teleport'] = actions.pose(game, bot)
        say(f'  p0shoot: bot {bot} put at {tuple(round(v, 2) for v in spot)}; pose now {res["pose_after_teleport"]}')
        u, uh = actions.unit_record(game, bot)
        o = goto._object(p, base, uh)
        first = p.read(o, 0x1000) + p.read(u, 0x1000)
        prev = first
        t0, k = time.time(), 0
        while time.time() - t0 < secs:
            fl = struct.unpack('<I', a.action(0)[4:8])[0] & ~0x00800010
            a.on([(0x08, yaw + math.pi), (0x0C, 0.0), (0x20, 0.0), (0x24, 0.0), (0x70, 0.0), (0x04, fl)])
            time.sleep(0.25)
            if not actions.pose(game, bot):
                say(f'  p0shoot: bot {bot} died after {time.time() - t0:.1f} s')
                res['died_after'] = round(time.time() - t0, 1)
                break
            try:
                cur = p.read(o, 0x1000) + p.read(u, 0x1000)
            except OSError:
                break
            dr = drops_all(prev, cur)
            if dr:
                res['samples'].append([round(time.time() - t0, 2), [[hex(x), y, z] for x, y, z in dr[:20]]])
            prev = cur
            if k < 3 and time.time() - t0 > 1 + k * 3:
                shot.save(os.path.join(HERE, f'shot-p0shoot-{k}.bmp'))
                k += 1
        total = drops_all(first, prev)
        res['total_drops'] = [[hex(x), y, z] for x, y, z in total[:40]]
        say(f'  p0shoot: total drops {res["total_drops"][:10]}')
    finally:
        a.uninstall()
        json.dump(res, open(os.path.join(HERE, 'p0shoot.json'), 'w'), indent=1, default=str)
    return res


def ammo_compare(game, say, a=0, b=1, size=0x800):
    """Pair the objects your unit and a bot's unit point at the same offset (weapons, ammo holders) and list the
    small integers / floats you have and the bot lacks (yours > 0, bot's == 0): the ammo. -> ammo-compare.json"""
    p, base = game.p, game.base
    ha, _ = handles_of(game, a)
    hb, _ = handles_of(game, b)
    out = []
    for off, h0 in ha.items():
        h1 = hb.get(off)
        if not h1:
            continue
        try:
            o0, o1 = goto._object(p, base, h0), goto._object(p, base, h1)
            x, y = p.read(o0, size), p.read(o1, size)
        except OSError:
            continue
        diffs = []
        for k in range(0, size, 4):
            i0, i1 = struct.unpack_from('<i', x, k)[0], struct.unpack_from('<i', y, k)[0]
            f0 = struct.unpack_from('<f', x, k)[0]
            if i1 == 0 and 0 < i0 <= 2000:
                diffs.append([hex(k), 'i', i0])
            elif i1 == 0 and f0 == f0 and 0.5 <= f0 <= 2000 and f0 == int(f0):
                diffs.append([hex(k), 'f', f0])
        if diffs:
            out.append({'unit_off': off, 'mine': hex(h0), 'bot': hex(h1), 'diffs': diffs[:40]})
    json.dump(out, open(os.path.join(HERE, 'ammo-compare.json'), 'w'), indent=1)
    say(f'  ammo_compare: {len(out)} paired objects where you have values the bot lacks')
    for r in out[:12]:
        say(f'    {r["unit_off"]} {r["mine"]}/{r["bot"]}: {r["diffs"][:8]}')
    return out


def give_ammo(game, say, b, a=0, size=0x800):
    """Copy every 'you > 0, bot == 0' small value from ammo_compare into the bot's paired objects (fills
    magazines and reserves; the bot's other values are untouched). Returns the number of words written."""
    p, base = game.p, game.base
    n = 0
    written = []
    for r in ammo_compare(game, lambda *_: None, a, b, size):
        o1 = goto._object(p, base, int(r['bot'], 16))
        if (int(r['bot'], 16) & 0x1FFF) < 0x10 or (int(r['mine'], 16) & 0x1FFF) < 0x10:
            continue                       # low-index shared/global objects: not equipment
        # only adjacent (magazine, reserve) int pairs, like your primary's 13 / 411 at +0x1C8 / +0x1CC: the 08:26
        # and 08:38 crashes came from also writing 120 / 168 / 976 / 1112 (sizes / offsets) into another object
        ints = {int(off, 16): val for off, kind, val in r['diffs'] if kind == 'i'}
        for off, val in sorted(ints.items()):
            nxt = ints.get(off + 4)
            if nxt is None or not (1 <= val <= 300 and val < nxt <= 2000) or val % 8 == 0 == nxt % 8:
                continue
            p.write(o1 + off, struct.pack('<2i', val, nxt))
            n += 2
            written.append([r['bot'], hex(off), val, nxt, r['unit_off']])
    say(f'  give_ammo: bot {b}: {n} words written {[w[:4] for w in written][:10]}')
    try:
        allw = json.load(open(os.path.join(HERE, 'ammo-written.json')))
    except (OSError, ValueError):
        allw = {}
    allw[str(b)] = written
    json.dump(allw, open(os.path.join(HERE, 'ammo-written.json'), 'w'), indent=1)
    return n


def ammo_report(game, say):
    """The (magazine, reserve) pairs give_ammo filled, read back now: lower than what was written = it fired."""
    p, base = game.p, game.base
    try:
        allw = json.load(open(os.path.join(HERE, 'ammo-written.json')))
    except (OSError, ValueError):
        say('  ammo_report: nothing written yet'); return
    for b, rows in allw.items():
        now = []
        for h, off, mag, res_, _ in rows:
            try:
                o = goto._object(p, base, int(h, 16))
                now.append([h, off, (mag, res_), struct.unpack('<2i', p.read(o + int(off, 16), 8))])
            except OSError as exc:
                now.append([h, off, (mag, res_), str(exc)])
        say(f'  ammo_report: bot {b}: {now}')


def ammo_slots(game, b, a=0, size=0x800):
    """[(bot object handle, offset, mag, reserve)]: the (mag, reserve) int pairs of YOUR equipment objects
    (1 <= mag <= 300 < ... reserve <= 2000, the 13 / 411 pattern) at the same place in the bot's paired object,
    whatever the bot has there now (0, or partly used). Used to keep bots topped up."""
    p, base = game.p, game.base
    ha, _ = handles_of(game, a)
    hb, _ = handles_of(game, b)
    out, seen = [], set()
    for off_u, h0 in ha.items():
        h1 = hb.get(off_u)
        if not h1 or (h0 & 0x1FFF) < 0x10 or (h1 & 0x1FFF) < 0x10 or h1 in seen:
            continue
        try:
            x = p.read(goto._object(p, base, h0), size)
            y = p.read(goto._object(p, base, h1), size)
        except OSError:
            continue
        for k in range(0, size - 4, 4):
            m0, r0 = struct.unpack_from('<2i', x, k)
            m1, r1 = struct.unpack_from('<2i', y, k)
            if 1 <= m0 <= 300 and m0 < r0 <= 2000 and not (m0 % 8 == 0 and r0 % 8 == 0) \
                    and 0 <= m1 <= m0 and 0 <= r1 <= r0 and (m1, r1) != (m0, r0) or \
                    (1 <= m0 <= 300 and m0 < r0 <= 2000 and (m1, r1) == (m0, r0) and (h1, k) in AMMO_KNOWN):
                out.append((h1, k, m0, r0))
                seen.add(h1)
    for h1, k, _, _ in out:
        AMMO_KNOWN.add((h1, k))
    return out


AMMO_KNOWN = set()


AMMO_SLOTS = [('obj+0x580', 0x1C8), ('obj+0xc94', 0x3E8)]   # (unit offset of the object, offset of (size, ammo))
# 09:41: bot 2 got (13, 411) there at 08:59, fired, the user took damage, and the second word fell to 386 = the
# ammo left. Your own copy never drops (this activity gives you endless ammo); bots run dry, so keep them topped up.


REFILL_LOG = []


AMMO_PATHS = [('obj+0x3f0', 0x150, 0xE00)]   # unit off -> object; that object's +0x150 -> ammo object; +0xE00
# 11:50: on this path yours reads 2280, bot 1 540, bot 2 0 (and a bot's drained 1320 -> 0 at +0xE00 at 11:14)


def follow(game, idx, unit_off, child_off):
    p, base = game.p, game.base
    _, uh = actions.unit_record(game, idx)
    o = goto._object(p, base, uh)
    h1 = struct.unpack('<I', p.read(o + int(unit_off[4:], 16), 4))[0]
    o1 = goto._object(p, base, h1)
    h2 = struct.unpack('<I', p.read(o1 + child_off, 4))[0]
    return goto._object(p, base, h2), h2


PATH_FLOOR, SLOT_FLOOR = 999, 400


def refill_paths(game, b, a=0):
    p = game.p
    n = 0
    for uoff, coff, field in AMMO_PATHS:
        try:
            oa, _ = follow(game, a, uoff, coff)
            ob, _ = follow(game, b, uoff, coff)
            va = struct.unpack('<i', p.read(oa + field, 4))[0]
            vb = struct.unpack('<i', p.read(ob + field, 4))[0]
        except OSError:
            continue
        REFILL_LOG.append((b, uoff, 'path', va, vb))
        # 14:36: you spawn with only the special loaded, so copying yours left bots empty at the start ->
        # never below PATH_FLOOR (infinite primary for bots)
        want = max(va if 50 <= va <= 20000 else 0, PATH_FLOOR)
        if vb < want:
            p.write(ob + field, struct.pack('<i', want)); n += 1
    return n


def refill(game, b, a=0):
    """Top up bot b's ammo from YOUR weapon in the same slot (each weapon keeps its own numbers): the second word
    back to yours when it falls under half, the first (13) copied when missing."""
    p, base = game.p, game.base
    try:
        _, ua = actions.unit_record(game, a)
        _, ub = actions.unit_record(game, b)
        oa, ob = goto._object(p, base, ua), goto._object(p, base, ub)
    except OSError:
        return 0
    n = 0
    for where, k in AMMO_SLOTS:
        try:
            ha = struct.unpack('<I', p.read(oa + int(where[4:], 16), 4))[0]
            hb = struct.unpack('<I', p.read(ob + int(where[4:], 16), 4))[0]
            wa, wb = goto._object(p, base, ha), goto._object(p, base, hb)
            size0, ammo0 = struct.unpack('<2i', p.read(wa + k, 8))
            size1, ammo1 = struct.unpack('<2i', p.read(wb + k, 8))
        except OSError as exc:
            REFILL_LOG.append((b, where, 'error', str(exc)))
            continue
        REFILL_LOG.append((b, where, hex(ha), hex(hb), (size0, ammo0), (size1, ammo1)))
        del REFILL_LOG[:-40]
        if not (1 <= size0 <= 300 and 0 < ammo0 <= 5000):
            continue
        # 10:44: writing this pair is what gives a fresh bot ~1 min of real fire, and the 'below half' rule never
        # fired (the second word wanders: 311 / 430 / 1284), so rewrite both whenever they differ from yours
        ammo0 = max(ammo0, SLOT_FLOOR)
        if size1 != size0 or ammo1 < ammo0:
            p.write(wb + k, struct.pack('<2i', size0, ammo0)); n += 2
    return n + refill_paths(game, b, a)


AMMO_PROBE = [('obj+0x5c', (0x88, 0x8c, 0x128)), ('obj+0x83c', (0x630, 0x76c, 0x770)),
              ('obj+0x580', (0x1c8, 0x1cc, 0x5c0)), ('obj+0xc94', (0x3e8, 0x3ec, 0x7e0))]


def ammo_probe(game, say, idxs=range(0, 6)):
    """Your candidate ammo fields (from p0ammo, 09:31) next to each bot's: the object each unit points at from the
    same unit offset, and its ints at the candidate offsets."""
    p, base = game.p, game.base
    out = {}
    for i in idxs:
        try:
            u, uh = actions.unit_record(game, i)
            o = goto._object(p, base, uh)
        except OSError:
            continue
        row = {}
        for where, offs in AMMO_PROBE:
            h = struct.unpack('<I', p.read(o + int(where[4:], 16), 4))[0]
            try:
                ob = goto._object(p, base, h)
                row[where] = [hex(h)] + [struct.unpack('<i', p.read(ob + k, 4))[0] for k in offs]
            except OSError:
                row[where] = [hex(h), 'stale']
        out[i] = row
        say(f'  ammo_probe: player {i}: {row}')
    json.dump(out, open(os.path.join(HERE, 'ammo-probe.json'), 'w'), indent=1)
    return out


def ammodrain(game, bot, say, secs=100.0, every=5.0):
    """Bot fires nonstop from spawn (they shoot ~1 min, then click). Every `every` s snapshot its unit (0x2000)
    and every object it points at (0x1000). Keep ints that start > 0 and end < 1/4 of the start, mostly
    decreasing: the ammo. -> bodylab/ammodrain.json"""
    p, base = game.p, game.base
    hs, uh = handles_of(game, bot)
    order = sorted(set(hs.values()) | {uh})
    where = {uh: ['unit']}
    for off, h in hs.items():
        where.setdefault(h, []).append(off)
    a = actions.Actions(game, bot)
    a.install()
    snaps, times = [], []
    try:
        t0 = time.time(); nxt = 0.0
        while time.time() - t0 < secs:
            fl = struct.unpack('<I', a.action(0)[4:8])[0] & ~0x00800010
            a.on([(0x20, 0.0), (0x24, 0.0), (0x70, 1.0), (0x04, fl | 0x00800000)])
            if time.time() - t0 >= nxt:
                snap = {}
                for h in order:
                    n = 0x2000 if h == uh else 0x1000
                    try:
                        snap[h] = struct.unpack('<%di' % (n // 4), p.read(goto._object(p, base, h), n))
                    except OSError:
                        pass
                snaps.append(snap); times.append(round(time.time() - t0, 1)); nxt += every
            time.sleep(0.1)
    finally:
        a.uninstall()
    rows = []
    for h in order:
        series = [s_.get(h) for s_ in snaps]
        if any(x is None for x in series):
            continue
        for j in range(len(series[0])):
            v = [s_[j] for s_ in series]
            if not (0 < v[0] <= 5000 and 0 <= v[-1] < v[0] / 4):
                continue
            steps = sum(1 for k in range(len(v) - 1) if v[k + 1] < v[k])
            ups = sum(1 for k in range(len(v) - 1) if v[k + 1] > v[k])
            if steps >= 3 and ups <= 1:
                rows.append([hex(h), hex(j * 4), where.get(h, [])[:3], v])
    json.dump({'times': times, 'rows': rows}, open(os.path.join(HERE, 'ammodrain.json'), 'w'), indent=1)
    say(f'  ammodrain: bot {bot}: {len(rows)} counters ran down gradually: ' + str([r[:2] + [r[3]] for r in rows[:6]]))
    return rows


def objects_deep(game, idx, size=0x1000, limit=400):
    """Handles reachable from players[idx]'s unit in two hops (unit -> equipment -> its parts)."""
    p, base = game.p, game.base
    hs, uh = handles_of(game, idx)
    seen = {uh} | set(hs.values())
    frontier = list(set(hs.values()))
    for h in frontier:
        if len(seen) >= limit:
            break
        try:
            blk = p.read(goto._object(p, base, h), size)
        except OSError:
            continue
        for (x,) in struct.iter_unpack('<I', blk):
            if x in seen or x in (0, 0xFFFFFFFF) or (x >> 16) == 0:
                continue
            try:
                goto._object(p, base, x)
            except OSError:
                continue
            seen.add(x)
    return sorted(seen), uh


def ammohunt(game, bot, say, secs=150.0, every=2.0, size=0x1000):
    """Find the real ammo: give `bot` the ammo write (it then fires ~1 min), hold fire, snapshot every object
    within two hops of its unit every 2 s. Report ints that are > 0 at the start and stay 0 for the last 20 s
    (the clicking), and how they moved. -> bodylab/ammohunt.json"""
    p, base = game.p, game.base
    objs, uh = objects_deep(game, bot)
    say(f'  ammohunt: watching {len(objs)} objects around bot {bot}')
    a = actions.Actions(game, bot)
    a.install()
    snaps, times = [], []
    try:
        say(f'  ammohunt: ammo write {refill(game, bot)} words')
        t0 = time.time(); nxt = 0.0
        while time.time() - t0 < secs:
            fl = struct.unpack('<I', a.action(0)[4:8])[0] & ~0x00800010
            a.on([(0x20, 0.0), (0x24, 0.0), (0x70, 1.0), (0x04, fl | 0x00800000)])
            if time.time() - t0 >= nxt:
                snap = {}
                for h in objs:
                    n = 0x2000 if h == uh else size
                    try:
                        snap[h] = p.read(goto._object(p, base, h), n)
                    except OSError:
                        pass
                snaps.append(snap); times.append(round(time.time() - t0, 1)); nxt += every
            time.sleep(0.1)
    finally:
        a.uninstall()
    tail = max(1, int(20 / every))
    rows = []
    for h in objs:
        series = [s_.get(h) for s_ in snaps]
        if any(x is None for x in series):
            continue
        n = len(series[0]) // 4
        arr = [struct.unpack('<%di' % n, x) for x in series]
        for j in range(n):
            v = [a_[j] for a_ in arr]
            if 0 < v[0] <= 10000 and all(x == 0 for x in v[-tail:]):
                downs = sum(1 for k in range(len(v) - 1) if v[k + 1] < v[k])
                if downs >= 2:                      # counted down over time, not a one-shot flag
                    rows.append([hex(h), hex(j * 4), downs, v[::3]])
    rows.sort(key=lambda r: -r[2])
    json.dump({'times': times, 'objects': len(objs), 'rows': rows}, open(os.path.join(HERE, 'ammohunt.json'), 'w'), indent=1)
    say(f'  ammohunt: {len(rows)} counters went from >0 to 0 for good: ' + str([r[:3] + [r[3][:12]] for r in rows[:8]]))
    return rows


def two_hop(game, idx, size=0x1000):
    """{(unit_off, child_off): handle} for objects two hops from players[idx]'s unit."""
    p, base = game.p, game.base
    hs, uh = handles_of(game, idx)
    out = {}
    for off1, h1 in hs.items():
        try:
            blk = p.read(goto._object(p, base, h1), size)
        except OSError:
            continue
        for k, (x,) in enumerate(struct.iter_unpack('<I', blk)):
            if x in (0, 0xFFFFFFFF, uh, h1) or (x >> 16) == 0:
                continue
            try:
                goto._object(p, base, x)
            except OSError:
                continue
            out[(off1, hex(k * 4))] = x
    return out


AMMO_FIELD = 0xE00     # 11:14: a bot's special drained 1320 -> 0 here (two hops from the unit), then it clicked


def ammo_path(game, say, b=1, field=AMMO_FIELD):
    """Your two-hop objects next to bot b's, with the value at +field for both: where yours is large and the bot's
    is 0 / lower is the weapon ammo. -> bodylab/ammo-path.json"""
    p, base = game.p, game.base
    mine, theirs = two_hop(game, 0), two_hop(game, b)
    rows = []
    for key, h0 in mine.items():
        h1 = theirs.get(key)
        if not h1:
            continue
        try:
            v0 = struct.unpack('<i', p.read(goto._object(p, base, h0) + field, 4))[0]
            v1 = struct.unpack('<i', p.read(goto._object(p, base, h1) + field, 4))[0]
        except OSError:
            continue
        if 50 <= v0 <= 20000 or 50 <= v1 <= 20000:
            rows.append([key[0], key[1], hex(h0), v0, hex(h1), v1])
    json.dump(rows, open(os.path.join(HERE, 'ammo-path.json'), 'w'), indent=1)
    say(f'  ammo_path: bot {b}: {len(rows)} paths with a plausible +{field:#x}: {rows[:12]}')
    return rows


class HpWatch:
    """During a fight, once a second snapshot every object within two hops of each player's unit and keep
    fields (int or float) that start at their maximum, drop by > 10 % at least twice and climb back to that
    maximum (shields / health regenerate). -> bodylab/hpwatch.json"""

    def __init__(self, game, players=(0, 1, 2), size=0x800):
        self.g, self.size = game, size
        self.objs = {}
        for i in players:
            try:
                self.objs[i] = objects_deep(game, i, size=0x800, limit=200)[0]
            except OSError:
                pass
        self.stats = {}          # (player, handle, off, kind) -> [start, max, min, drops, recoveries, last]
        self.t = 0.0

    def tick(self, now):
        if now - self.t < 2.0:
            return
        self.t = now
        p, base = self.g.p, self.g.base
        for i, hs in self.objs.items():
            for h in hs:
                try:
                    blk = p.read(goto._object(p, base, h), self.size)
                except OSError:
                    continue
                fs = struct.unpack('<%df' % (self.size // 4), blk)
                for j, v in enumerate(fs):
                    if not (v == v) or not (0.05 <= v <= 5000.0):   # shields / health may be 0..1
                        continue
                    key = (i, h, j * 4)
                    st = self.stats.get(key)
                    if st is None:
                        self.stats[key] = [v, v, v, 0, 0, v]
                        continue
                    last = st[5]
                    if v < last * 0.9:
                        st[3] += 1
                    elif v >= st[0] and last < st[0] * 0.95:
                        st[4] += 1
                    st[1] = max(st[1], v); st[2] = min(st[2], v); st[5] = v

    def report(self, say):
        rows = [[i, hex(h), hex(off), round(st[0], 2), round(st[2], 2), st[3], st[4]]
                for (i, h, off), st in self.stats.items()
                if st[3] >= 2 and st[4] >= 1 and st[0] == st[1] and st[2] < st[0] * 0.8]
        rows.sort(key=lambda r: (-r[6], -r[5]))
        json.dump(rows, open(os.path.join(HERE, 'hpwatch.json'), 'w'), indent=1)
        say(f'  hpwatch: {len(rows)} fields dropped and regenerated: {rows[:12]}')
        return rows


def deathwatch(game, say, secs=300.0, every=0.5, players=(1, 2, 3, 4, 5)):
    """While the user kills bots: every 0.5 s read each bot's player record (0x2AF0), unit object (0x1000) and unit
    record (0x2000), keeping only change points. Report step changes (steady >= 5 s before and after); fields that
    step on several bots = 'dead' candidates. -> bodylab/deathwatch.json"""
    p, base = game.p, game.base
    last, changes = {}, {}             # key -> value; key -> [(k, old, new)]
    t0 = time.time()
    k = 0
    while time.time() - t0 < secs:
        for i in players:
            r = phantom.player0(game) + i * phantom.STRIDE
            regs = []
            try:
                regs.append(('player', p.read(r, 0x2AF0)))
                u, uh = actions.unit_record(game, i)
                regs.append(('uobj', p.read(goto._object(p, base, uh), 0x1000)))
                regs.append(('urec', p.read(u, 0x2000)))
            except OSError:
                pass
            for name, blk in regs:
                for j, v in enumerate(struct.unpack('<%dI' % (len(blk) // 4), blk)):
                    key = (i, name, j * 4)
                    old = last.get(key)
                    if old is not None and old != v:
                        cl = changes.setdefault(key, [])
                        if len(cl) < 40:
                            cl.append((k, old, v))
                    last[key] = v
        k += 1
        time.sleep(every)
    need = int(5 / every)
    steps = {}
    for (i, name, off), cl in changes.items():
        if len(cl) > 6:
            continue                    # keeps changing: not a state flag
        ks = [c[0] for c in cl]
        for n, (kk, old, new) in enumerate(cl):
            before = kk - (ks[n - 1] if n else 0)
            after = (ks[n + 1] if n + 1 < len(ks) else k) - kk
            if before >= need and after >= need:
                steps.setdefault((name, off), []).append([i, round(kk * every, 1), old, new])
    rows = sorted(([name, hex(off), len({s_[0] for s_ in v}), v[:8]] for (name, off), v in steps.items()),
                  key=lambda r: -r[2])
    json.dump(rows, open(os.path.join(HERE, 'deathwatch.json'), 'w'), indent=1)
    say(f'  deathwatch: {len(rows)} fields stepped; most players: {rows[:10]}')
    return rows


class DeathWatch:
    """deathwatch as a brain-loop watcher (players 0..5, every 0.5 s, change points only). Team-B bots keep
    shooting you, so your own deaths show the game's 'dead' fields. report() -> bodylab/deathwatch.json"""

    def __init__(self, game, players=(0, 1, 2, 3, 4, 5), every=0.5):
        self.g, self.players, self.every = game, players, every
        self.last, self.changes, self.k, self.t = {}, {}, 0, 0.0
        self.t0 = time.time()

    def tick(self, now):
        if now - self.t < self.every:
            return
        self.t = now
        p, base = self.g.p, self.g.base
        for i in self.players:
            r = phantom.player0(self.g) + i * phantom.STRIDE
            regs = []
            try:
                regs.append(('player', p.read(r, 0x2AF0)))
                u, uh = actions.unit_record(self.g, i)
                regs.append(('uobj', p.read(goto._object(p, base, uh), 0x1000)))
                regs.append(('urec', p.read(u, 0x2000)))
            except OSError:
                pass
            for name, blk in regs:
                for j, v in enumerate(struct.unpack('<%dI' % (len(blk) // 4), blk)):
                    key = (i, name, j * 4)
                    old = self.last.get(key)
                    if old is not None and old != v:
                        cl = self.changes.setdefault(key, [])
                        if len(cl) < 40:
                            cl.append((self.k, round(now - self.t0, 1), old, v))
                    self.last[key] = v
        self.k += 1

    def report(self, say):
        need = int(5 / self.every)
        steps = {}
        for (i, name, off), cl in self.changes.items():
            if len(cl) > 12:
                continue
            ks = [c[0] for c in cl]
            for n, (kk, t, old, new) in enumerate(cl):
                before = kk - (ks[n - 1] if n else 0)
                after = (ks[n + 1] if n + 1 < len(ks) else self.k) - kk
                if before >= need and after >= 4:
                    steps.setdefault((name, off), []).append([i, t, old, new])
        rows = sorted(([name, hex(off), len(v), v[:10]] for (name, off), v in steps.items()), key=lambda r: -r[2])
        json.dump(rows, open(os.path.join(HERE, 'deathwatch.json'), 'w'), indent=1)
        p0 = [r for r in rows if any(x[0] == 0 for x in r[3])]
        say(f'  deathwatch: {len(rows)} fields stepped; with player 0: {p0[:10]}')
        return rows


LOCALIZED = {}   # bot index -> its own identity before localize


def unlocalize(game, idx):
    old = LOCALIZED.get(idx)
    if old:
        game.p.write(phantom.player0(game) + idx * phantom.STRIDE + 0x620, old)
    return old


def localize(game, idx, say):
    """Test: give players[idx] the local identity (player record +0x620, 8 bytes; 0x918960 'is local' compares
    it with the local one). 13:31: bots never damage bots (bot 2 survived 3 hunters for 5 min) while they damage
    you and you them -> damage may need a local attacker or victim. Returns the old identity."""
    p = game.p
    r0 = phantom.player0(game)
    r = r0 + idx * phantom.STRIDE
    old = p.read(r + 0x620, 8)
    if old != p.read(r0 + 0x620, 8):
        LOCALIZED[idx] = old
    p.write(r + 0x620, p.read(r0 + 0x620, 8))
    say(f'  localize: player {idx} identity {old.hex()} -> {p.read(r + 0x620, 8).hex()} (yours)')
    return old


class DownWatch:
    """For local bots: every 0.5 s keep the last 8 snapshots of each bot's unit object (0x1000) + unit record
    (0x2000) and the objects one hop away (0x800 each). When the bot's +0xA30 flag goes 0 -> 0x100 / 0x101
    (down / dead), compare the snapshot ~3 s before with now: floats / ints that were > 0 and are now 0 or under
    30 % are counted per (region, offset). Offsets that hit on most downs = health / shield.
    -> bodylab/downwatch.json"""

    def __init__(self, game, players=(1, 2, 3, 4, 5)):
        self.g, self.players = game, players
        self.hist = {i: [] for i in players}
        self.flag = {i: 0 for i in players}
        self.hits, self.events, self.t = {}, [], 0.0
        self.one_hop = {}

    def regions(self, i):
        p, base = self.g.p, self.g.base
        u, uh = actions.unit_record(self.g, i)
        o = goto._object(p, base, uh)
        if self.one_hop.get(i, (None,))[0] != uh:
            hs, _ = handles_of(self.g, i)
            self.one_hop[i] = (uh, sorted(set(hs.values()))[:60])
        out = [('uobj', p.read(o, 0x1000)), ('urec', p.read(u, 0x2000))]
        for n, h in enumerate(self.one_hop[i][1]):
            try:
                out.append((f'hop{n}', p.read(goto._object(p, base, h), 0x800)))
            except OSError:
                out.append((f'hop{n}', b''))
        return o, out

    def tick(self, now):
        if now - self.t < 0.5:
            return
        self.t = now
        p = self.g.p
        for i in self.players:
            try:
                o, regs = self.regions(i)
                fv = struct.unpack('<I', p.read(o + 0xA30, 4))[0]
            except OSError:
                continue
            h = self.hist[i]
            h.append(regs)
            del h[:-8]
            if self.flag[i] == 0 and fv in (0x100, 0x101) and len(h) >= 7:
                old, cur = dict(h[0]), dict(regs)
                ev = []
                for name, blk in cur.items():
                    ob = old.get(name)
                    if not ob or len(ob) != len(blk) or not blk:
                        continue
                    fa = struct.unpack('<%df' % (len(ob) // 4), ob)
                    fb = struct.unpack('<%df' % (len(blk) // 4), blk)
                    ia = struct.unpack('<%di' % (len(ob) // 4), ob)
                    ib = struct.unpack('<%di' % (len(blk) // 4), blk)
                    for j in range(len(fa)):
                        hit = (fa[j] == fa[j] and 0.05 <= fa[j] <= 10000 and fb[j] == fb[j] and fb[j] < fa[j] * 0.3) or \
                              (0 < ia[j] <= 100000 and ib[j] == 0)
                        if hit:
                            key = f'{name}+{j * 4:#x}'
                            self.hits[key] = self.hits.get(key, 0) + 1
                            ev.append(key)
                self.events.append([i, round(now, 1), fv, len(ev)])
            self.flag[i] = fv

    def report(self, say):
        n = len(self.events)
        rows = sorted(self.hits.items(), key=lambda kv: -kv[1])[:60]
        json.dump({'events': self.events, 'top': rows}, open(os.path.join(HERE, 'downwatch.json'), 'w'), indent=1)
        say(f'  downwatch: {n} downs; offsets that dropped on most of them: {rows[:15]}')
        return rows


# Teams. 0x1D9CE0(teamA, teamB) is the game's disposition test: 1 friendly (same team or allied bit set in the
# matrix at [eboot+0x25D9CB0]), 0 hostile, 2 no team (-1/-2). A player's team: object of handle player record +4;
# if that object's +0x54 != -1 the team is the signed byte at +0xA0 (0x301CB0).
ALLY_MATRIX_PTR = 0x25D9CB0  # 56578 eboot address, unverified (no source in #809)


TEAM_TABLE = 0x2689580   # 14:45: a plain array (entries [+8], stride [+0x10] = 0x1C0), not the object table | 56578, unverified


def _team_obj(game, idx):
    p = game.p
    r = phantom.player0(game) + idx * phantom.STRIDE
    t = game.base + TEAM_TABLE
    return p.u(t + 8, 'Q') + (p.u(r + 4, 'I') & 0x1FFF) * p.u(t + 0x10, 'I')


def teams(game, say, n=6):
    p, out = game.p, {}
    for i in range(n):
        try:
            o = _team_obj(game, i)
            u = None
            try:
                uo = goto._object(p, game.base, p.u(phantom.player0(game) + i * phantom.STRIDE + 0x644, 'I'))
                u = (p.u(uo + 0x54, 'i'), p.u(uo + 0xA0, 'b'))
            except OSError:
                pass
            out[i] = {'obj+0x54': p.u(o + 0x54, 'i'), 'team(+0xa0)': p.u(o + 0xA0, 'b'), 'unit(+0x54,+0xa0)': u}
        except OSError as exc:
            out[i] = str(exc)
    try:
        m = p.u(game.base + ALLY_MATRIX_PTR, 'Q')
        out['ally_matrix'] = p.read(m, 32).hex()
    except OSError as exc:
        out['ally_matrix'] = str(exc)
    for k, v in out.items():
        say(f'  team {k}: {v}')
    return out


def setteam(game, idx, team, say):
    o = _team_obj(game, idx)
    old = game.p.u(o + 0xA0, 'b')
    game.p.write(o + 0xA0, bytes([team & 0xFF]))
    say(f'  setteam: player {idx} team {old} -> {game.p.u(o + 0xA0, "b")}')


# 15:20: the team that counts. 0x1DA870(handle, team) / 0x1DA8A0(handle) keep one signed byte per object index in
# the array at [eboot+0x25D9CC0] (0x5DC bytes). A player's biped handle is at its team-table entry +0x54; the
# per-frame player update (0x301580) copies the biped's byte into the entry's +0xA0, which 0x1D9CE0 compares.
# You are 0; our bodies start at -1 (no team). Written once it stays (set at biped init / team change only).
TEAM_ARRAY_PTR = 0x25D9CC0  # 56578 eboot address, unverified (no source in #809)


def body_team_slot(game, idx):
    p = game.p
    h = p.u(_team_obj(game, idx) + 0x54, 'I')
    if h == 0xFFFFFFFF:
        raise OSError('no body')
    i = h & 0x1FFF
    if i >= 0x5DC:
        raise OSError('object index past the team array')
    return p.u(game.base + TEAM_ARRAY_PTR, 'Q') + i


def set_body_team(game, idx, team):
    a = body_team_slot(game, idx)
    if game.p.u(a, 'b') != team:
        game.p.write(a, bytes([team & 0xFF]))
        return True
    return False


# 17:05 THE REAL AMMO (value scan on your HUD: 9/94 -> 8 -> 6 -> 4 while firing): the held weapon is the object of
# handle unit object +0x83C; its +0x2490 = reserve, +0x2494 = rounds in the magazine. Every bot read 0 / 0 there
# (the clicking). Bots get the reserve topped up; the game reloads from it by itself.
WEAPON_LINK, RESERVE, MAGAZINE = 0x83C, 0x2490, 0x2494
RESERVE_FLOOR, RESERVE_FILL = 60, 150


def held_weapon(game, idx):
    p, base = game.p, game.base
    _, uh = actions.unit_record(game, idx)
    uo = goto._object(p, base, uh)
    return goto._object(p, base, p.u(uo + WEAPON_LINK, 'I'))


def refill(game, b, a=0, heavy=False):
    """Top up bot b's held weapon reserve (not heavy unless asked: heavy ammo only comes from drops)."""
    if heavy:
        return 0
    w = held_weapon(game, b)
    res = game.p.u(w + RESERVE, 'i')
    if 0 <= res < RESERVE_FLOOR:
        game.p.write(w + RESERVE, struct.pack('<i', RESERVE_FILL))
        if game.p.u(w + MAGAZINE, 'i') == 0:
            pass        # the game reloads from the reserve when the bot pulls the trigger
        return 1
    return 0


def held_handle(game, idx):
    p, base = game.p, game.base
    _, uh = actions.unit_record(game, idx)
    return p.u(goto._object(p, base, uh) + WEAPON_LINK, 'I')
