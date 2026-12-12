# SPDX-License-Identifier: GPL-2.0-or-later
# ADDRESS PROVENANCE: every eboot address, offset and code site in this file is for build 56578 (the 01.33 eboot).
# Source: unverified. The PR (Broadcastsage #809) names no Ghidra export or capture; the author reports reading
# them from the client's code in one live lab session. Re-derive before trusting them (see README.md).
"""Player actions for the second Guardian (crucible-bots): the per-tick simulation update's player_actions.

Code (01.33 eboot): the sim tick 0x74BE60 calls the players update 0x914A80 at 0x74C092 with rdi = the tick's
update block (eboot 0x26C70E0). In it: +0x10 = valid-player mask, +0x20 + i*0xE0 = player i's action (0xDC bytes
copied at 0x9158FC; checked by 0x914550; flags at +4 and +0x78). 0x915820.. applies each valid player's action to
that player's unit (+0x644). Player 1 never gets one (no console sends it), so his body stands still.

Hook (persistent while on): 0x74C092 'call 0x914A80' -> trampoline in code padding 0x18D4300 -> cave in our own
memory: when data[0] == 1, copy player 0's action into slot data[4], set its mask bit, then apply up to 16
(offset, dword) overrides from data+0x20, count ticks at data+8; then jump to 0x914A80 as before.
"""
import ctypes, struct, time
from ctypes import wintypes as wt
import goto, phantom

UPDATE = 0x26C70E0  # 56578 eboot address, unverified (no source in #809)
SITE, TARGET = 0x74C092, 0x914A80  # 56578 eboot address, unverified (no source in #809)
TRAMP = 0x18D4300  # 56578 eboot address, unverified (no source in #809)
CAVE = bytes.fromhex('48b8000000000000a5a58038017562575341544989f8448b6010488d58404585e47447448b0b498d70204d69d1e00000004a8d3c164989fbb91c000000fcf348a5450fab4810488d73048b0e83f9ff740d8b56044189140b4883c608ebec4881c30001000041ffccebb4ff4008415c5b5f48b8804a910000005a5affe0')
# data: +0 on, +8 ticks, +0x10 N slots; slot k at +0x40 + k*0x100: u32 player index, then (u32 offset, u32 value)..., 0xFFFFFFFF


class Actions:
    def __init__(self, game, index):
        self.g, self.p, self.base, self.index = game, game.p, game.base, index
        k32 = ctypes.WinDLL('kernel32', use_last_error=True)
        k32.VirtualAllocEx.restype = ctypes.c_void_p
        k32.VirtualAllocEx.argtypes = [wt.HANDLE, ctypes.c_void_p, ctypes.c_size_t, wt.DWORD, wt.DWORD]
        self.data = k32.VirtualAllocEx(self.p.h, None, 0x1000, 0x3000, 0x04)
        self.code = k32.VirtualAllocEx(self.p.h, None, 0x1000, 0x3000, 0x40)
        if not self.data or not self.code:
            raise OSError(f'VirtualAllocEx failed ({ctypes.get_last_error()})')
        c = bytearray(CAVE)
        for i in range(len(c) - 7):
            tag = c[i + 6:i + 8]
            if tag == b'\xa5\xa5':
                c[i:i + 8] = struct.pack('<Q', self.data)
            elif tag == b'\x5a\x5a':
                c[i:i + 8] = struct.pack('<Q', self.base + (struct.unpack_from('<Q', c, i)[0] & 0xFFFFFFFFFFFF))
        self.p.write(self.code, bytes(c))
        self.indices = list(index) if isinstance(index, (list, tuple)) else [index]
        self.index = self.indices[0]
        hdr = struct.pack('<B7xIxxxxI', 0, 0, len(self.indices)).ljust(0x40, b'\0')
        self.p.write(self.data, hdr)
        for k, i in enumerate(self.indices):
            self.p.write(self.data + 0x40 + k * 0x100, struct.pack('<I', i) + b'\xff' * 8)
        self.orig = None

    def install(self):
        p, base, gw = self.p, self.base, self.g.g
        site = base + SITE
        orig = p.read(site, 5)
        if orig[0] != 0xE8 or site + 5 + struct.unpack('<i', orig[1:])[0] != base + TARGET:
            raise OSError(f'0x74C092 is not "call 0x914A80" ({orig.hex()})')
        pad = p.read(base + TRAMP, 14)
        if any(pad) and not pad.startswith(b'\xff\x25'):
            raise OSError('code padding 0x18D4300 is not free')
        gw['patch_code'](p, base + TRAMP, b'\xff\x25\x00\x00\x00\x00' + struct.pack('<Q', self.code))
        gw['patch_code'](p, site, b'\xe8' + struct.pack('<i', base + TRAMP - (site + 5)))
        self.orig = orig

    def uninstall(self):
        if self.orig:
            self.p.write(self.data, b'\x00')
            self.g.g['patch_code'](self.p, self.base + SITE, self.orig)
            self.orig = None

    def context(self, index=None):
        """(byte0, byte1) the action must start with for this player's unit: 1 and the unit record's +0xA58
        (0x916628 / 0x916644 skip the action otherwise; player 0's action carries HIS unit's value)."""
        u, _ = unit_record(self.g, self.index if index is None else index)
        return 1 | (self.p.read(u + 0xA58, 1)[0] << 8)

    def set(self, index, overrides=()):
        """Overrides for bot `index` (up to 30 (offset, float|int)); player 0's action is the template."""
        k = self.indices.index(index)
        try:
            w0 = self.context(index) | (struct.unpack('<I', self.action(0)[0:4])[0] & 0xFFFF0000)
            overrides = [(0, w0)] + [o for o in overrides if o[0] != 0]
        except OSError:
            pass
        blob = b''
        for off, val in list(overrides)[:30]:
            v = struct.pack('<f', val) if isinstance(val, float) else struct.pack('<I', val & 0xFFFFFFFF)
            blob += struct.pack('<I', off) + v
        self.p.write(self.data + 0x40 + k * 0x100 + 4, blob + b'\xff' * 8)

    def on(self, overrides=(), index=None):
        self.set(self.index if index is None else index, overrides)
        self.p.write(self.data, b'\x01')

    def off(self):
        self.p.write(self.data, b'\x00')

    def ticks(self):
        return self.p.u(self.data + 8, 'I')

    def action(self, i):
        return self.p.read(self.base + UPDATE + 0x20 + i * 0xE0, 0xE0)

    def mask(self):
        return self.p.u(self.base + UPDATE + 0x10, 'I')


def pose(game, index):
    """(position xyz, rotation 4 floats at T+0xD0) of players[index]'s body, or None."""
    p, base = game.p, game.base
    r = phantom.player0(game) + index * phantom.STRIDE
    uh = p.u(r + 0x644, 'I')
    if uh in (0, 0xFFFFFFFF):
        return None
    unit = goto._object(p, base, uh)
    th = p.u(unit + 0x2C, 'I')
    T = p.u(base + goto.TRANSFORM_BASE, 'Q') + (th & 0x1FFF) * p.u(base + goto.TRANSFORM_STRIDE, 'I')
    return list(struct.unpack('<3f', p.read(T + 0xE0, 12))), list(struct.unpack('<4f', p.read(T + 0xD0, 16)))


def unit_record(game, index):
    """The unit record of players[index]'s body: object -> [+0x68] -> record (0xBD5C50's walk). -> (addr, handle)"""
    p, base = game.p, game.base
    r = phantom.player0(game) + index * phantom.STRIDE
    uh = p.u(r + 0x644, 'I')
    o = goto._object(p, base, uh)
    table = base + goto.OBJECT_TABLE
    entries, mask = p.u(table + 8, 'Q'), p.u(table + 0x28, 'i') & 0xFFFFFFFFFFFFFFFF
    e2 = entries + (p.u(o + 0x68, 'I') & 0x1FFF) * 32
    return (e2 - (mask & p.u(e2 + 8, 'Q'))) & 0xFFFFFFFFFFFFFFFF, uh


def control_state(game, index):
    p = game.p
    u, uh = unit_record(game, index)
    b, own1, own2 = p.read(u + 0x9D0, 1)[0], p.u(u + 0x9D4, 'I'), p.u(u + 0x9D8, 'I')
    return {'unit': hex(uh), 'flags_9d0': hex(b), 'owner_9d4': hex(own1), 'owner_9d8': hex(own2)}


SET_CONTROLLED = 0xBD5CA0   # (unit handle, 1): sets unit record +0x9D0 bits 0|1 (0xBD5C50 is the players update's gate) | 56578, unverified


def discover(game, index, say, hold=2.5, shots=True):
    """Which action fields move / turn player `index`: mirror player 0's (idle) action, then set each dword
    offset to 1.0 in turn and measure the body's movement and rotation."""
    import json, os, math
    a = Actions(game, index)
    out = {'slot0_idle': a.action(0).hex(), 'tests': []}
    for i in (0, index):
        try:
            out[f'control_p{i}'] = control_state(game, i)
        except OSError as exc:
            out[f'control_p{i}'] = str(exc)
        say(f'  actions: player {i} unit control state {out[f"control_p{i}"]}')
    try:
        if int(out[f'control_p{index}']['flags_9d0'], 16) & 1 == 0:
            uh = int(out[f'control_p{index}']['unit'], 16)
            phantom.call_live(game, SET_CONTROLLED, uh, say, rsi=1)
            out[f'control_p{index}_after'] = control_state(game, index)
            say(f'  actions: set controlled -> {out[f"control_p{index}_after"]}')
    except (OSError, TypeError, KeyError) as exc:
        say(f'  actions: set controlled failed: {exc}')
    a.install()
    try:
        nonlocal_hold = [hold]

        def measure(over):
            a.on(over)
            t0 = a.ticks()
            p0 = pose(game, index)
            time.sleep(nonlocal_hold[0] / 2)
            if shots:
                try:
                    import shot
                    tag = '-'.join(f'{o:x}_{v}' for o, v in over) or 'base'
                    shot.save(os.path.join(os.path.dirname(os.path.abspath(__file__)), f'shot-disc-{tag}.bmp'))
                except Exception:  # noqa: BLE001
                    pass
            time.sleep(nonlocal_hold[0] / 2)
            p1 = pose(game, index)
            if not p0 or not p1:
                return {'error': 'no body'}
            d = [round(p1[0][k] - p0[0][k], 3) for k in range(3)]
            q = [round(p1[1][k] - p0[1][k], 4) for k in range(4)]
            return {'ticks': a.ticks() - t0, 'move': d, 'dist': round(math.sqrt(sum(x * x for x in d)), 3),
                    'rot': q, 'pos': [round(x, 2) for x in p1[0]]}
        base_r = measure([])
        out['baseline'] = base_r
        out['slot1_mirrored'] = a.action(index).hex()
        out['mask'] = hex(a.mask())
        say(f'  actions: mirror on, {base_r.get("ticks")} ticks in {hold} s; baseline move {base_r.get("dist")}')
        if not base_r.get('ticks'):
            say('  actions: the hook never ran; stopping')
            return out
        plan_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'discover-plan.json')
        if os.path.exists(plan_file):   # [[hold_s, [[offset, value], ...]], ...]; value float or int
            plan = json.load(open(plan_file))
        else:
            plan = [[hold, [[off, 1.0]]] for off in list(range(0x08, 0x78, 4)) + list(range(0x7C, 0xDC, 4))]
        for h, over in plan:
            nonlocal_hold[0] = h
            over = [(int(o, 16) if isinstance(o, str) else o, v) for o, v in over]
            r = measure(over)
            off = over[0][0] if over else 0
            r['over'] = [[hex(o), v] for o, v in over]
            out['tests'].append(r)
            if r.get('dist', 0) > 0.3 or max(abs(x) for x in r.get('rot', [0])) > 0.02:
                say(f'  actions: {r["over"]} -> move {r.get("move")} rot {r.get("rot")} ({r.get("ticks")} ticks)')
            if r.get('error'):
                say(f'  actions: {r["over"]}: {r["error"]}; stopping')
                break
        a.on([])
        time.sleep(1)
    finally:
        a.off()
        a.uninstall()
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'actions-discovery.json'), 'w') as f:
            json.dump(out, f, indent=1)
    return out


def probe(game, index, say, over=((0x70, 1.0),), secs=6):
    """With the mirror + overrides on, sample what reaches player `index`: the unit record's control area
    (+0x9D0..+0xB50), the player record's +0x2930 action copy and +0x650..+0x660, and the pose. -> probe-act.json"""
    import json, os
    a = Actions(game, index)
    p = game.p
    r0 = phantom.player0(game)
    out = {'over': [[hex(o), v] for o, v in over], 'samples': []}
    try:
        g98 = p.u(game.base + 0x273EA98, 'Q')
        out['players_state_273ea98'] = p.read(g98, 0x10).hex()   # byte 0 != 0: 0x9158DE takes the stored-control path
    except OSError as exc:
        out['players_state_273ea98'] = str(exc)
    a.install()
    try:
        a.on(list(over))
        for k in range(secs):
            time.sleep(1)
            smp = {'t': k + 1, 'ticks': a.ticks(), 'mask': hex(a.mask())}
            for i in (0, index):
                try:
                    u, uh = unit_record(game, i)
                    smp[f'u{i}_9d0'] = p.read(u + 0x9D0, 0x180).hex()
                    if k in (0, secs - 1):
                        smp[f'o{i}_full'] = p.read(goto._object(p, game.base, uh), 0xA00).hex()
                        smp[f'u{i}_full'] = p.read(u, 0xC00).hex()
                except OSError as exc:
                    smp[f'u{i}_9d0'] = str(exc)
                r = r0 + i * phantom.STRIDE
                smp[f'p{i}_650'] = p.read(r + 0x650, 0x10).hex()
                smp[f'p{i}_2930'] = p.read(r + 0x2930, 0xE0).hex()
                smp[f'pose{i}'] = pose(game, i)
            smp['slot1'] = a.action(index).hex()
            out['samples'].append(smp)
        say(f'  probe-act: {a.ticks()} ticks; p1 pose {pose(game, index)}')
    finally:
        a.off()
        a.uninstall()
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'probe-act.json'), 'w') as f:
            json.dump(out, f, indent=1)
    return out
