# SPDX-License-Identifier: GPL-2.0-or-later
# ADDRESS PROVENANCE: every eboot address, offset and code site in this file is for build 56578 (the 01.33 eboot).
# Source: unverified. The PR (Broadcastsage #809) names no Ghidra export or capture; the author reports reading
# them from the client's code in one live lab session. Re-derive before trusting them (see README.md).
"""Damage-event tap (crucible-bots). The HUD's event handlers for the local player's damage events live in a table
of member-function pointers in the eboot's data: [eboot+0x19A5278] = 0x73F3D0 ('caused damage to', edx=1) and
[eboot+0x19A5290] = 0x73F6B0 ('received damage from'). Both start with ev = 0x3283F0(esi = event index). The tap
points each entry at a cave that copies the 0x100-byte event record into a ring buffer, then jumps to the original.
Ring: data + 0 = u32 count, entries at data + 0x40 + (n % 256) * 0x108: u32 tag (1 caused / 2 received), u32 n,
then 0x100 bytes of the event."""
import ctypes, struct
from ctypes import wintypes as wt

# 18:58: patching the member-pointer table did nothing (0 events while you died): it is copied at start-up. So the
# code is patched instead: the first bytes of each handler (up to and including 'call 0x3283F0') jump to a cave that
# re-runs them, copies the event record, and jumps back right after that call.
HOOKS = [  # (function, bytes replaced, return address, prologue to replay (before the call), tag)
    (0x73F3D0, 16, 0x73F3E0, bytes.fromhex('554889e5535048 89fb89f7'.replace(' ', '')), 1),
    (0x73F6B0, 17, 0x73F6C1, bytes.fromhex('554889e541565348 89fb89f7'.replace(' ', '')), 2),
]
EVENT_OF = 0x3283F0  # 56578 eboot address, unverified (no source in #809)
RING, ESIZE = 256, 0x108


def _cave(data, ev_fn, ret, prologue, tag):
    q = lambda v: struct.pack('<Q', v)
    c = prologue
    c += b'\x48\xB8' + q(ev_fn) + b'\xFF\xD0'          # mov rax, 0x3283F0; call rax   (as the original call)
    log = b''
    log += b'\x49\x89\xC0'                              # mov r8, rax
    log += b'\x49\xB9' + q(data)                         # mov r9, data
    log += b'\x41\x8B\x09'                              # mov ecx, [r9]
    log += b'\x41\x89\xCA'                              # mov r10d, ecx
    log += b'\x81\xE1\xFF\x00\x00\x00'               # and ecx, 0xff
    log += b'\x69\xC9' + struct.pack('<I', ESIZE)        # imul ecx, ecx, ESIZE
    log += b'\x49\x8D\x7C\x09\x40'                    # lea rdi, [r9 + rcx + 0x40]
    log += b'\xC7\x07' + struct.pack('<I', tag)          # mov dword [rdi], tag
    log += b'\x44\x89\x57\x04'                         # mov [rdi + 4], r10d
    log += b'\x48\x83\xC7\x08'                         # add rdi, 8
    log += b'\x4C\x89\xC6'                              # mov rsi, r8
    log += b'\xB9\x10\x00\x00\x00'                    # mov ecx, 0x10 (0x80 bytes, all we read; 19:18 the game closed)
    log += b'\xF3\x48\xA5'                              # rep movsq
    log += b'\x41\xFF\x01'                              # inc dword [r9]
    log += b'\x4C\x89\xC0'                              # mov rax, r8
    c += b'\x48\x85\xC0' + b'\x74' + bytes([len(log)])   # test rax, rax; je over the log
    c += log
    c += b'\x48\xB9' + q(ret) + b'\xFF\xE1'            # mov rcx, ret; jmp rcx
    return c


class DamageTap:
    def __init__(self, game):
        self.g, self.p, self.base = game, game.p, game.base
        k32 = ctypes.WinDLL('kernel32', use_last_error=True)
        k32.VirtualAllocEx.restype = ctypes.c_void_p
        k32.VirtualAllocEx.argtypes = [wt.HANDLE, ctypes.c_void_p, ctypes.c_size_t, wt.DWORD, wt.DWORD]
        self.data = k32.VirtualAllocEx(self.p.h, None, 0x40 + RING * ESIZE + 0x100, 0x3000, 0x04)
        self.code = k32.VirtualAllocEx(self.p.h, None, 0x1000, 0x3000, 0x40)
        self.p.write(self.data, b'\x00' * 0x40)
        self.saved = []
        self.seen = 0

    def install(self):
        off = 0
        for fn, n, ret, prologue, tag in HOOKS:
            orig = self.p.read(self.base + fn, n)
            if orig[:len(prologue)] != prologue:
                raise OSError(f'{fn:#x} starts {orig.hex()}, expected {prologue.hex()}')
            cave = _cave(self.data, self.base + EVENT_OF, self.base + ret, prologue, tag)
            self.p.write(self.code + off, cave)
            jmp = b'\x48\xB8' + struct.pack('<Q', self.code + off) + b'\xFF\xE0'
            self.g.g['patch_code'](self.p, self.base + fn, jmp + b'\x90' * (n - len(jmp)))
            self.saved.append((fn, orig))
            off += (len(cave) + 15) & ~15

    def uninstall(self):
        for fn, orig in self.saved:
            self.g.g['patch_code'](self.p, self.base + fn, orig)
        self.saved = []

    def poll(self):
        n = self.p.u(self.data, 'I')
        out = []
        for k in range(max(self.seen, n - RING), n):
            e = self.p.read(self.data + 0x40 + (k % RING) * ESIZE, ESIZE)
            tag, idx = struct.unpack_from('<II', e, 0)
            out.append((tag, idx, e[8:]))
        self.seen = n
        return out
