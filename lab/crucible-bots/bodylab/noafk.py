# SPDX-License-Identifier: GPL-2.0-or-later
# ADDRESS PROVENANCE: every eboot address, offset and code site in this file is for build 56578 (the 01.33 eboot).
# Source: unverified. The PR (Broadcastsage #809) names no Ghidra export or capture; the author reports reading
# them from the client's code in one live lab session. Re-derive before trusting them (see README.md).
"""Switch off the inactivity kick in the running game (see bodylab.no_afk). Safe to run any time; repeats are no-ops.

Also puts in the null-marker guard that bots firing with real ammo need (see the end of this file).
All addresses are 56578 (01.33) and were found in a live lab session: re-derive before trusting them elsewhere."""
import os, struct, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'unlock'))
from unlock_crucible import running_emulator, load_winguest  # noqa: E402

emu = running_emulator()
if not emu:
    sys.exit('no game')
os.environ['D1_SHADPS4'] = emu
g = load_winguest()
p, base = g['open_client']()
blk = p.u(base + 0x2693DF8, 'Q')
if blk:
    a = blk + 0xD0 + 8
    old = p.u(a, 'i')
    if old != 0x7FFFFFFF:
        p.write(a, struct.pack('<i', 0x7FFFFFFF))
    print(f'no-afk: inactivity timeout {old} ms -> off')
else:
    print('no-afk: tunables block not there yet')

# The kick still came with the timeout off: it is the in-world state's prerequisite 1 failing with reason
# 0x12 (0x792CD0 loops the prerequisites, 0x792ED0 checks one: 0 pass, 1 pending, else fail, reason in [rcx]).
# Hook that one call (0x792D32) so a failure whose reason is 0x12 (inactivity) counts as a pass.
import ctypes
from ctypes import wintypes as wt
SITE, TARGET, TRAMP = 0x792D32, 0x792ED0, 0x18D4320  # 56578 eboot address, unverified (no source in #809)
CAVE = bytes.fromhex('4883ec0849bbd02e790000005a5a41ffd34883c40883f801740d85c0740941833c2412750231c0c3')
site = base + SITE
cur = p.read(site, 5)
dest = site + 5 + struct.unpack('<i', cur[1:])[0]
if cur[0] == 0xE8 and dest == base + TRAMP:
    print('no-afk: prerequisite hook already in')
elif cur[0] == 0xE8 and dest == base + TARGET:
    k32 = ctypes.WinDLL('kernel32', use_last_error=True)
    k32.VirtualAllocEx.restype = ctypes.c_void_p
    k32.VirtualAllocEx.argtypes = [wt.HANDLE, ctypes.c_void_p, ctypes.c_size_t, wt.DWORD, wt.DWORD]
    mem = k32.VirtualAllocEx(p.h, None, 0x1000, 0x3000, 0x40)
    c = bytearray(CAVE)
    i = c.index(b'\x5a\x5a') - 6
    c[i:i + 8] = struct.pack('<Q', base + TARGET)
    p.write(mem, bytes(c))
    pad = p.read(base + TRAMP, 14)
    if any(pad):
        sys.exit('no-afk: code padding 0x18D4320 not free')
    g['patch_code'](p, base + TRAMP, b'\xff\x25\x00\x00\x00\x00' + struct.pack('<Q', mem))
    g['patch_code'](p, site, b'\xe8' + struct.pack('<i', base + TRAMP - (site + 5)))
    print('no-afk: prerequisite hook in (inactivity failures pass)')
else:
    print(f'no-afk: 0x792D32 is not the expected call ({cur.hex()}); hook not installed')

# Bots firing with ammo crashed the game at 0x82C6ED: 0x82C670 (copy one 16-byte marker row of an object's
# component at +0x58) has no null check, and a bot's weapon has no such component. Make the null case return
# false through the existing 'xor al,al; ret' at 0x82C721: 'je 0x82C6E7' (74 0C at 0x82C6D9) -> 'je 0x82C721' (74 46).
# The callers (0x81F538 / 0x81F708 loops) ignore the result, so the row just keeps its old value.
je_site = base + 0x82C6D9
cur = p.read(je_site, 2)
if cur == b'\x74\x46':
    print('null-marker guard: already in')
elif cur == b'\x74\x0c' and p.read(base + 0x82C721, 3) == b'\x30\xc0\xc3':
    g['patch_code'](p, je_site, b'\x74\x46')
    print('null-marker guard: in (bots with ammo no longer crash the game at 0x82C6ED)')
else:
    print(f'null-marker guard: 0x82C6D9 is {cur.hex()}; left alone')
