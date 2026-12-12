# SPDX-License-Identifier: GPL-2.0-or-later
"""Screenshot of the game window to a .bmp (no extra packages): PrintWindow into a DIB, written by hand."""
import ctypes, struct, subprocess
from ctypes import wintypes as wt

u32, g32 = ctypes.WinDLL('user32'), ctypes.WinDLL('gdi32')


def game_window():
    out = subprocess.run(['tasklist', '/FI', 'IMAGENAME eq shadPS4.exe', '/FO', 'CSV', '/NH'], capture_output=True, text=True).stdout
    pids = [int(l.split('","')[1]) for l in out.splitlines() if l.startswith('"shadPS4')]
    found = []
    EnumProc = ctypes.WINFUNCTYPE(wt.BOOL, wt.HWND, wt.LPARAM)

    def cb(h, _):
        pid = wt.DWORD()
        u32.GetWindowThreadProcessId(h, ctypes.byref(pid))
        if pid.value in pids and u32.IsWindowVisible(h):
            r = wt.RECT()
            u32.GetWindowRect(h, ctypes.byref(r))
            if r.right - r.left > 300:
                found.append((h, r))
        return True
    u32.EnumWindows(EnumProc(cb), 0)
    return found[0] if found else (None, None)


def save(path):
    h, r = game_window()
    if not h:
        raise OSError('no game window')
    w, ht = r.right - r.left, r.bottom - r.top
    hdc = u32.GetWindowDC(h)
    mdc = g32.CreateCompatibleDC(hdc)
    bmp = g32.CreateCompatibleBitmap(hdc, w, ht)
    g32.SelectObject(mdc, bmp)
    u32.PrintWindow(h, mdc, 2)
    bi = struct.pack('<IiiHHIIiiII', 40, w, -ht, 1, 24, 0, 0, 0, 0, 0, 0)
    stride = (w * 3 + 3) & ~3
    buf = ctypes.create_string_buffer(stride * ht)
    g32.GetDIBits(mdc, bmp, 0, ht, buf, ctypes.c_char_p(bi), 0)
    with open(path, 'wb') as f:
        f.write(b'BM' + struct.pack('<IHHI', 14 + 40 + len(buf.raw), 0, 0, 54) + bi + buf.raw)
    g32.DeleteObject(bmp); g32.DeleteDC(mdc); u32.ReleaseDC(h, hdc)
    return path
