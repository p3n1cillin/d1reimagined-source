# SPDX-License-Identifier: GPL-2.0-or-later
# ADDRESS PROVENANCE: every eboot address, offset and code site in this file is for build 56578 (the 01.33 eboot).
# Source: unverified. The PR (Broadcastsage #809) names no Ghidra export or capture; the author reports reading
# them from the client's code in one live lab session. Re-derive before trusting them (see README.md).
"""Second Guardian (crucible-bots): turn the client patch's phantom member on and watch the player pipeline.

The patch (content/prepare.py PHANTOM_PATCH) adds a second member to each replicate_membership push while the flag
at eboot 0x2F6AF40 is set. The client's own code should then add player record 1 and, each tick, build its biped
(0x411830 -> 0x32D180) from players[1]+0x1660 with our character's gear. This reads the gates in order
(d1reimagined ps4/design/player-in-world.md 1.10): players block count, players[i]+0x0C spawn bits, +0x1660
definition, +0x644 biped handle, and the biped's position.
"""
import struct, time
import goto

FLAG, COUNTER = 0x2F6AF40, 0x2F6AF44  # 56578 eboot address, unverified (no source in #809)
PLAYERS = 0x273EA80          # "players" block pointer in OUR eboot (01.33: registered by 0x90C710 -> 0x23F290("players", 0x14, 0x2AF0)). | 56578, unverified
                             # The d1reimagined docs say 0x2725700, but that is the 01.29 eboot.
STRIDE = 0x2AF0


def players(game):
    p, base = game.p, game.base
    hdr = p.u(base + PLAYERS, 'Q')
    if not hdr:
        return {'live': 0, 'hwm': -1, 'bits': '0x0', 'injections': p.u(base + COUNTER, 'I'), 'players': [], 'note': 'players block not allocated'}
    elems, live, hwm = p.u(hdr + 8, 'Q'), p.u(hdr + 0x5C, 'i'), p.u(hdr + 0x18, 'i')
    try:
        bits = p.u(p.u(hdr, 'Q'), 'I')  # +0x00 -> active bit vector (first word)
    except Exception:  # noqa: BLE001
        bits = 0
    out = []
    for i in range(4 if not 0 <= hwm < 20 else max(hwm + 1, 4)):
        r = elems + i * STRIDE
        rec = {'i': i, 'active': bool(bits >> i & 1), 'spawn_bits': p.u(r + 0x0C, 'I'),
               'def_1660': f'{p.u(r + 0x1660, "Q"):#018x}', 'def_85c': f'{p.u(r + 0x85C, "Q"):#018x}',
               'unit_644': p.u(r + 0x644, 'I')}
        uh = rec['unit_644']
        if uh not in (0, 0xFFFFFFFF):
            try:
                unit = goto._object(p, base, uh)
                th = p.u(unit + 0x2C, 'I')
                T = p.u(base + goto.TRANSFORM_BASE, 'Q') + (th & 0x1FFF) * p.u(base + goto.TRANSFORM_STRIDE, 'I')
                rec['position'] = [round(v, 2) for v in struct.unpack('<3f', p.read(T + 0xE0, 12))]
            except Exception as exc:  # noqa: BLE001
                rec['position'] = f'? ({exc})'
        out.append(rec)
    return {'live': live, 'hwm': hwm, 'bits': f'{bits:#x}', 'injections': p.u(base + COUNTER, 'I'), 'players': out}


def set_flag(game, on):
    game.p.write(game.base + FLAG, bytes([1 if on else 0]))


def line(s):
    parts = [f"live {s['live']} bits {s['bits']} injections {s['injections']}"]
    for r in s['players']:
        parts.append(f"[{r['i']}] active={int(r['active'])} spawn={r['spawn_bits']:#x} def={r['def_1660'][-8:]} "
                     f"unit={r['unit_644']:#x} pos={r.get('position', '-')}")
    return ' | '.join(parts)


# ---------------------------------------------------------------------------------------------------------------
# Live add (no reload): call the client's own add-player function on the simulation thread, the way sim-queue
# element "add player" does (0xBA9E8F: call 0x90EE70(index, record, 0)), with a record built from player 0.
#   0x90EE70(edi = player index, rsi = 0xE8-byte add record, edx = 0)  -- our 01.33 eboot, read from the code:
#     0x74930 allocates players[index]; 0x302640 its network-player entry; 0x90F180 fills the record:
#     rec+0x01 -> (+0x610 bit 2), +0x02 -> +0x62C, +0x08 -> +0x630, +0x0C identity -> +0x620, +0x18 -> +0x638,
#     +0x28 -> +0x614, +0x30..+0xE8 (character block) -> +0x760..+0x818 (0x9111C0).
#   Identity == the local one ([0x273EA90]+0xA9) makes it "local"; we change one byte so it is a second player.
# Hook: the one call into the sim-element dispatcher (0xBAD376: call 0xBA9330) is pointed at a small cave in the
# code padding (0x18D4280, after the client patch's cave which ends at 0x18D41E4). The cave runs our call once,
# on that thread, then jumps to 0xBA9330 as before. The hook is removed after it ran.
import ctypes
from ctypes import wintypes as wt

REPL_BLOCK = 0x273DCD0       # replicated players block: +0xD0 + i*0xE8 = add records (0x906750 re-adds from it) | 56578, unverified
ADD_PLAYER = 0x90EE70  # 56578 eboot address, unverified (no source in #809)
# Hook sites: a call that runs every frame on the game's main thread, inside the frame's simulation step:
# main loop 0x594460 -> 0x5938E0 -> 0x74B590 (sim step) -> 0x74B680 (drain the sim queues; 5x per step).
# (try 2 used 0xBAD376, the call into the add-player element's dispatcher: it only runs when such an element
# arrives, and none did in 20 s.)
# First: the frame pacer's wait (0x5944DC: call 0xF4F80 = sceKernelWaitSema wrapper), measured earlier this
# project to run once per frame on the game's main loop thread; the call runs between two frames.
# 20:41 lesson: 0x594460 (the pacer loop) is the TIME_CONTROL thread, not the game thread. add/dress ran there,
# but the body build touches the game thread's TLS (0xCB147A: fs-relative profiler slot, null on TIME_CONTROL) and
# the game halted. The players update itself, 0x914A80, is called from the simulation tick 0x74BE60 at 0x74C092
# (call 0x914A80, rdi = the tick context, kept by the cave): that is the thread that builds the local player's body.
SITES = [(0x74C092, 0x914A80)]  # 56578 eboot address, unverified (no source in #809)
CAVE = 0x18D4280  # 56578 eboot address, unverified (no source in #809)


def player0(game):
    p, base = game.p, game.base
    return p.u(p.u(base + PLAYERS, 'Q') + 8, 'Q')


def build_record(game, salt=0):
    """(record bytes, where it came from, both candidates for the log)."""
    p, base = game.p, game.base
    r0 = player0(game)
    ident = p.read(r0 + 0x620, 8)
    rec = bytearray(0xE8)
    rec[0] = 1
    rec[1] = 1 if p.read(r0 + 0x610, 1)[0] & 2 else 0
    rec[2] = p.read(r0 + 0x62C, 1)[0]
    rec[0x08:0x0C] = p.read(r0 + 0x630, 4)
    rec[0x0C:0x14] = ident
    rec[0x18:0x20] = p.read(r0 + 0x638, 8)
    rec[0x28:0x30] = p.read(r0 + 0x614, 8)
    rec[0x30:0xE8] = p.read(r0 + 0x760, 0xB8)
    built, src, repl = bytes(rec), 'rebuilt from player 0', None
    blk = p.u(base + REPL_BLOCK, 'Q')
    if blk:
        for i in range(20):
            raw = p.read(blk + 0xD0 + i * 0xE8, 0xE8)
            if raw[0] and raw[0x0C:0x14] == ident:
                repl, src = raw, f'replicated block entry {i}'
                break
    out = bytearray(repl or built)
    out[0x13] ^= 0x40                      # a different identity: not the local player
    out[0x12] ^= salt & 0xFF               # and a different one per bot
    return bytes(out), src, {'rebuilt': built.hex(), 'replicated': repl.hex() if repl else None}


def _cave(data, base, target):
    """Once (state 1 -> 2 -> 3): rax = [data+0x10](edi=[data+4], rsi=[data+0x18], edx=[data+0x20]); [data+8] = eax.
    Then jumps on to the hooked call's own target. rdi/rsi are kept for the hooked call; stack stays 16-aligned."""
    q = lambda v: struct.pack('<Q', v)
    body = (b'\xC6\x00\x02' b'\x57\x56\x50' b'\x8B\x78\x04' b'\x48\x8B\x70\x18' b'\x8B\x50\x20'
            b'\x48\x8B\x48\x10' b'\xFF\xD1' b'\x59' b'\x89\x41\x08' b'\xC6\x01\x03' b'\x5E\x5F')
    return (b'\x48\xB8' + q(data) + b'\x80\x38\x01' + b'\x75' + bytes([len(body)]) + body
            + b'\x48\xB8' + q(base + target) + b'\xFF\xE0')


def call_live(game, fn, edi, say, rsi=None, edx=0, payload=b'', absolute=False):
    """Run game function eboot+fn(edi, rsi, edx) once on the game's main loop thread (between two frames).
    rsi=None passes a pointer to `payload` (copied into the game's memory). Returns eax."""
    p, base, g = game.p, game.base, game.g
    k32 = ctypes.WinDLL('kernel32', use_last_error=True)
    k32.VirtualAllocEx.restype = ctypes.c_void_p
    k32.VirtualAllocEx.argtypes = [wt.HANDLE, ctypes.c_void_p, ctypes.c_size_t, wt.DWORD, wt.DWORD]
    pad = p.read(base + CAVE, 0x80)
    if any(pad) and not pad.startswith(b'\x48\xB8'):       # empty, or our own cave from an earlier try
        raise OSError('the code padding at 0x18D4280 holds something else; not touching it')
    data = k32.VirtualAllocEx(p.h, None, 0x1000, 0x3000, 0x04)
    if not data:
        raise OSError(f'VirtualAllocEx failed ({ctypes.get_last_error()})')
    arg = data + 0x30 if rsi is None else rsi
    p.write(data, struct.pack('<BxxxIIxxxxQQI', 0, edi & 0xFFFFFFFF, 0, fn if absolute else base + fn, arg, edx)
            + b'\0' * 12 + payload)
    state = 0
    for site_off, target in SITES:
        site = base + site_off
        orig = p.read(site, 5)
        if orig[0] != 0xE8 or site + 5 + struct.unpack('<i', orig[1:])[0] != base + target:
            say(f'  site {site_off:#x} is not "call {target:#x}" ({orig.hex()}); skipped')
            continue
        g['patch_code'](p, base + CAVE, _cave(data, base, target))
        g['patch_code'](p, site, b'\xE8' + struct.pack('<i', base + CAVE - (site + 5)))
        p.write(data, b'\x01')                                         # arm
        t0 = time.time()
        while time.time() - t0 < 10:
            state = p.read(data, 1)[0]
            if state == 3:
                break
            time.sleep(0.02)
        if state == 1:
            p.write(data, b'\x00')                                     # disarm before unhooking
        g['patch_code'](p, site, orig)                                 # hook out either way
        if state == 3:
            break
        say(f'  {site_off:#x} did not run in 10 s (state {state})')
    if state != 3:
        raise OSError(f'no hook site ran the call (state {state}); hooks removed')
    return p.u(data + 8, 'I')


def add_live(game, index, rec, say):
    res = call_live(game, ADD_PLAYER, index, say, payload=rec)
    say(f'  add-player returned {res:#x}' + (' (FAILED: -1)' if res == 0xFFFFFFFF else ''))
    return res


SET_DEFINITION = 0x66AE90    # (player handle, &definition): resets then copies into players[i]+0x1660 (0x104F3A0) | 56578, unverified
CHAR_DATA = (0x850, 0x1660)  # players[i] character data: +0x850.. class/race/gender bytes, +0x85C definition hash,
                             # +0xE48 gear (0x912240 builds the +0x1660 definition from this range)


def dress(game, index, say):
    """Give players[index] player 0's character: copy the character data range (process paused while copying),
    then the game's own set-definition call on the main thread."""
    p, base, g = game.p, game.base, game.g
    r0 = player0(game)
    r1 = r0 + index * STRIDE
    lo, hi = CHAR_DATA
    blob = bytearray(p.read(r0 + lo, hi - lo))
    mine = p.read(r1 + lo, hi - lo)
    kept = 0
    for o in range(0, len(blob) - 7, 8):             # anything that looks like a pointer stays player 1's own
        v = struct.unpack_from('<Q', blob, o)[0]
        if 0x10000 <= v < 0x800000000000 and v >> 32:
            blob[o:o + 8] = mine[o:o + 8]
            kept += 1
    ntdll = g['ntdll']
    if ntdll.NtSuspendProcess(p.h) != 0:
        raise OSError('NtSuspendProcess failed')
    try:
        p.write(r1 + lo, bytes(blob))
    finally:
        ntdll.NtResumeProcess(p.h)
    say(f'  copied player 0 character data (+{lo:#x}..+{hi:#x}) to player {index} ({kept} pointer-like words left alone)')
    res = call_live(game, SET_DEFINITION, index, say, rsi=r0 + 0x1660)
    say(f'  set-definition ran; player {index} definition now {p.u(r1 + 0x1660, "Q"):#018x}')
    return res


# ---------------------------------------------------------------------------------------------------------------
# Body for a non-local player. The per-tick spawn (0x412800, called from the players update 0x914A80) only builds
# the LOCAL player's biped: its first gate 0x918960 is "identity == local" (0x412A67 je 0x414CC0). A remote
# player's biped normally comes over the network from his own console. So we run the local path's construction
# steps ourselves for player 1 (0x4139E0..0x413BA8 and 0x4145DF..0x41460F, same calls, same order):
#   def = 0x66AE60(h) (+0x1660, must not be -1); descriptor {..., +0x18 0x800, +0x20 0x10}; 0x308CA0(desc, def hash);
#   scope 0x24C4F0(g,1); params = 0x100FD30(desc); component [0x1975088]/[0x1975070] +0xC = 0x301C80(net entry);
#   0x308960(params, transform); component [0x19B1BE8]/[0x19B1BE0] team entry via 0x309360 + 0x26C2210/4;
#   component [0x191AE38]/[0x191AE18] +0xD = 1; biped = 0x32DBF0(params); obj = 0x6ED9F0(biped); 0x24C560(g);
#   attach 0x9139F0(player, obj).   Assembled with keystone (build script not included), 26 eboot-relative fixups.
SPAWN_CODE = bytes.fromhex('554889e55341544155415641574883ec084989f741c78770010000ffffffff418bbf6001000048b860ae660000005a5affd04885c00f84ab0200008338ff0f84a20200004989c5498d9f0008000048c743280000000048c7430800000000c74310ffffffff48c7030000000048c743201000000048c74318000800004889df418b750048b8a08c300000005a5affd084c00f844f020000498d3fbe0100000048b8f0c4240000005a5affd04889df48b830fd000100005a5affd04989c64889df48b88850970100005a5a488b008b3048b87050970100005a5a488b008b1048b8d090300000005a5affd04885c074504989c448b880ea730200005a5a488b00488b4008410fb78f600100004869c9f02a00008b7c080481e7ff1f000048b88095680200005a5a0faf78104803780848b8801c300000005a5affd0418944240c4c89f7498db74001000048b86089300000005a5affd04889df48b8e81b9b0100005a5a488b008b3048b8e01b9b0100005a5a488b008b1048b8d090300000005a5affd04885c074634989c448b8f01b9b0100005a5a488b008b10498b4c2410498d74241048ffc14889df48b86093300000005a5affd0498d442418490344241848b910226c0200005a5a8b11498b4c24108954c808490fbe550948be14226c0200005a5a8b14968954c80c4889df48b838ae910100005a5a488b008b3048b818ae910100005a5a488b008b1048b8d090300000005a5affd04885c07404c6400d014c89f748b8f0db320000005a5affd04189877001000083f8ff0f849800000089c748b8f0d96e0000005a5affd041898774010000498d3f48b860c5240000005a5affd0418bbf60010000418bb77401000048b8f039910000005a5affd0418bbf7001000048b8009e220000005a5affd083f8ff743925ff1f000048b9f097680200005a5a0faf4110488b79084863492848234c07084801c74829cf4989bf7801000048b8b0ef210000005a5affd0418b8770010000eb14498d3f48b860c5240000005a5affd0b8ffffffff4883c408415f415e415d415c5b5dc3')


BODY_TEAM = {}          # player index -> team slot for its body (see spawn_body)
BODY_TEAM_FN = None     # or a function index -> slot


def spawn_body(game, index, say, offset=(3.0, 0.0), at=None):
    p, base = game.p, game.base
    k32 = ctypes.WinDLL('kernel32', use_last_error=True)
    k32.VirtualAllocEx.restype = ctypes.c_void_p
    k32.VirtualAllocEx.argtypes = [wt.HANDLE, ctypes.c_void_p, ctypes.c_size_t, wt.DWORD, wt.DWORD]
    code = bytearray(SPAWN_CODE)
    # 15:10: comp B ("team entry") takes its team hash from [0x26C2214 + 4 * def byte +9]; every player shares one
    # definition, so every body got your team. BODY_TEAM[index] (0..4) picks the table slot instead:
    # movsx rdx, byte [r13+9] (49 0F BE 55 09) -> mov edx, imm32 (BA xx 00 00 00), same length.
    team = BODY_TEAM.get(index)
    if team is None and BODY_TEAM_FN:
        team = BODY_TEAM_FN(index)
    if team is not None:
        k = code.find(bytes.fromhex('490fbe5509'))
        code[k:k + 5] = b'\xBA' + struct.pack('<I', team)
        say(f'  spawn_body: player {index} body team slot {team}')
    for i in range(len(code) - 7):
        if code[i + 6:i + 8] == b'\x5a\x5a':
            code[i:i + 8] = struct.pack('<Q', base + (struct.unpack_from('<Q', code, i)[0] & 0xFFFFFFFFFFFF))
    fn = k32.VirtualAllocEx(p.h, None, 0x1000, 0x3000, 0x40)
    data = k32.VirtualAllocEx(p.h, None, 0x2000, 0x3000, 0x04)   # descriptor at +0x800 (21:12: at +0x40 it overran +0x160)
    if not fn or not data:
        raise OSError(f'VirtualAllocEx failed ({ctypes.get_last_error()})')
    p.write(fn, bytes(code))
    r0 = player0(game)
    r1 = r0 + index * STRIDE
    handle = (p.u(r1, 'H') << 16) | index
    # where: player 0's transform (rotation +0xD0, position +0xE0), 3 m along x
    # 15:55: while YOU are dead your body is gone and this failed ('stale object handle'): use anyone's body
    unit = None
    for src in [0] + [k for k in range(1, 12) if k != index]:
        try:
            unit = goto._object(p, base, p.u(r0 + src * STRIDE + 0x644, 'I'))
            break
        except OSError:
            continue
    if unit is None:
        raise OSError('no body anywhere to take a transform from')
    th = p.u(unit + 0x2C, 'I')
    T = p.u(base + goto.TRANSFORM_BASE, 'Q') + (th & 0x1FFF) * p.u(base + goto.TRANSFORM_STRIDE, 'I')
    xf = bytearray(p.read(T + 0xD0, 0x20))
    x, y, z = struct.unpack_from('<3f', xf, 0x10)
    # +0.6 m: at your height a body on rising ground starts inside it and falls through the map (03:00 run: players
    # 1 and 3 dropped to z -19.75 and lost their bodies); from 0.6 m up it just drops onto the floor
    if at is not None:                     # absolute spot (x, y, z of a floor point)
        x, y, z = at
        offset = (0.0, 0.0)
    struct.pack_into('<3f', xf, 0x10, x + offset[0], y + offset[1], z + 0.6)
    p.write(data + 0x140, bytes(xf))
    p.write(data + 0x160, struct.pack('<I', handle))
    say(f'  building player {index} (handle {handle:#x}) a body at offset {offset} from you')
    res = call_live(game, fn, 0, say, rsi=data, absolute=True)
    obj = p.u(data + 0x174, 'I')
    if p.u(data + 0x160, 'I') != handle:
        say(f'  WARNING: the player handle in the call data changed to {p.u(data + 0x160, "I"):#x} during the build')
    # read-only snapshot right after the build (the game died ~1 s later at 21:02): ownership links of players 0-2
    snap = {'data_170': p.read(data + 0x160, 0x20).hex()}
    try:
        netp = base + 0x2689580
        nb, ns = p.u(netp + 8, 'Q'), p.u(netp + 0x10, 'I')
        snap['net_table_2689600'] = p.read(p.u(base + 0x2689600, 'Q'), 0xB0).hex()
        for i in range(3):
            r = r0 + i * STRIDE
            snap[f'p{i}_000'] = p.read(r, 0x40).hex()
            snap[f'p{i}_600'] = p.read(r + 0x600, 0x70).hex()
            nh = p.u(r + 4, 'I')
            snap[f'p{i}_net'] = p.read(nb + (nh & 0x1FFF) * ns, 0x60).hex()
        bt = p.u(base + 0x2692228, 'Q') + (res & 0x1FFF) * p.u(base + 0x2692230, 'I')
        snap['biped_T_00'] = p.read(bt, 0x100).hex()
    except OSError as exc:
        snap['error'] = str(exc)
    import json, os
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'spawn-snapshot.json'), 'w') as f:
        json.dump(snap, f, indent=1)
    say(f'  biped {res:#x}' + (' (FAILED)' if res == 0xFFFFFFFF else f', object {obj:#x}, attached to player {index}'))
    pe = p.u(data + 0x178, 'Q')
    if pe:
        say(f'  physics woken (0x21EFB0): entry {pe:#x} +0x220 = {p.read(pe + 0x220, 4).hex()}')
    return res


def add_bot(game, say, index=None):
    """Add one bot player with a body (the guardian flow): add -> dress -> body. Returns its index."""
    import math
    st = players(game)
    used = int(st['bits'], 16)
    if index is None:
        index = next(i for i in range(1, 20) if not used >> i & 1)
    rec, src, _ = build_record(game, salt=index)
    add_live(game, index, rec, say)
    dress(game, index, say)
    ang = index * 2.4
    # players 1-2: the ring offset (both landed on open floor); 3+: offsets from you that bots walked across
    # in the 02:35 brains run (player 3 at the ring offset (3.3, 2.4) sat inside geometry and never moved)
    # (player 3's first two spots kept losing the body; (-2.2, -4.6) is where bots stood in the 03:39 brains run)
    open_floor = [(-2.2, -4.6), (4.4, -1.8), (-3.8, -1.2), (3.1, -5.1), (5.5, -0.4), (0.8, -5.4), (-2.8, -2.1), (4.1, -2.7)]
    off = (3.0 * math.cos(ang) + index * 0.5, 3.0 * math.sin(ang)) if index < 3 else open_floor[(index - 3) % len(open_floor)]
    spawn_body(game, index, say, offset=off)
    return index


# where dead bots come back (offsets from player 0 that bots were seen standing on)
RESPAWN_OFFSETS = [(-1.7, 2.0), (1.3, -3.0), (-2.2, -4.6), (4.4, -1.8), (-3.8, -1.2), (3.1, -5.1), (5.5, -0.4), (0.8, -5.4)]
