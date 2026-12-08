#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Unwrap a PS4 SELF (eboot.bin) to the plain ELF the D1 servers read (D1_EBOOT).

A straight port of Convert-D1SelfToElf in tools/ps4_setup/d1-tester-setup.ps1: the public SELF
layout only, no keys and no decryption. A segment still marked encrypted or compressed is refused.
An input that is already a plain ELF is copied unchanged. The result is checked against the build
registry's pin (build 56578: 29,249,016 bytes, sha256 672f0341...); a mismatch is reported and the
output deleted, as the Windows setup does.

    python3 d1-self-to-elf.py <eboot.bin> <out.elf>
"""

import hashlib
import struct
import sys
from pathlib import Path

PIN_SHA256 = "672f03411c0503dfbcda804cbb9fb27cdd9a8d73a8bcb71bf0c4f688073b0833"
PIN_BYTES = 29249016
SELF_MAGIC = 0x1D3D154F
ELF_MAGIC = 0x464C457F


def u16(b, o):
    return struct.unpack_from("<H", b, o)[0]


def u32(b, o):
    return struct.unpack_from("<I", b, o)[0]


def u64(b, o):
    return struct.unpack_from("<Q", b, o)[0]


def self_to_elf(data: bytes) -> bytes:
    if len(data) < 0x40 or u32(data, 0) != SELF_MAGIC:
        raise ValueError("not a SELF file (no 4F 15 3D 1D magic)")
    count = u16(data, 0x18)
    elf = 0x20 + 0x20 * count
    if elf + 0x40 > len(data) or u32(data, elf) != ELF_MAGIC:
        raise ValueError("the SELF has no ELF header after its segment table")
    phoff = u64(data, elf + 0x20)
    phentsize = u16(data, elf + 0x36)
    phnum = u16(data, elf + 0x38)
    head_end = phoff + phentsize * phnum
    if phentsize < 0x38 or elf + head_end > len(data):
        raise ValueError("the ELF program header table is outside the file")
    ph = []
    for j in range(phnum):
        o = elf + phoff + j * phentsize
        ph.append((u64(data, o + 8), u64(data, o + 0x20)))  # (p_offset, p_filesz)
    size = head_end
    for off, filesz in ph:
        if filesz > 0 and off + filesz > size:
            size = off + filesz
    if size > 512 * 1024 * 1024:
        raise ValueError("the ELF would be implausibly large")
    out = bytearray(size)
    out[0:head_end] = data[elf:elf + head_end]
    elf_end = -1
    self_end = -1  # of the data segment that ends last in the SELF
    for i in range(count):
        e = 0x20 + 0x20 * i
        flags = u64(data, e)
        if not flags & 0x800:
            continue  # signature and digest tables, not part of the image
        if flags & 0xA:
            raise ValueError(
                f"this eboot.bin is still encrypted or compressed (segment {i}, flags {flags:#x}); "
                "dump it decrypted")
        idx = flags >> 20
        if idx >= phnum:
            raise ValueError(f"segment {i} names program header {idx} of {phnum}")
        off = u64(data, e + 8)
        length = min(ph[idx][1], u64(data, e + 0x18))
        if length <= 0:
            continue
        if off + length > len(data):
            raise ValueError(f"segment {i} is outside the file")
        dst = ph[idx][0]
        out[dst:dst + length] = data[off:off + length]
        if off + length > self_end:
            elf_end = dst + length
            self_end = off + length
    if elf_end >= 0:
        tail = min(size - elf_end, len(data) - self_end)
        if tail > 0:
            out[elf_end:elf_end + tail] = data[self_end:self_end + tail]
    return bytes(out)


def main(argv):
    if len(argv) != 3:
        print(__doc__.strip().splitlines()[-1].strip(), file=sys.stderr)
        return 2
    src, dst = Path(argv[1]), Path(argv[2])
    data = src.read_bytes()
    if len(data) >= 4 and u32(data, 0) == ELF_MAGIC:
        elf = data
        how = "already a plain ELF, copied"
    else:
        try:
            elf = self_to_elf(data)
        except ValueError as e:
            print(f"refused: {e}", file=sys.stderr)
            return 1
        how = "unwrapped from the SELF"
    sha = hashlib.sha256(elf).hexdigest()
    if len(elf) != PIN_BYTES or sha != PIN_SHA256:
        print(f"MISMATCH: {len(elf)} bytes, sha256 {sha}; build 56578 is {PIN_BYTES} bytes, "
              f"{PIN_SHA256}. Not written.", file=sys.stderr)
        return 1
    dst.parent.mkdir(parents=True, exist_ok=True)
    tmp = dst.with_suffix(dst.suffix + ".tmp")
    tmp.write_bytes(elf)
    tmp.replace(dst)
    print(f"ok: {dst} ({how}; {len(elf)} bytes, sha256 {sha[:16]}..., build 56578)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
