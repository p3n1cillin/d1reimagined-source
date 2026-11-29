# SPDX-License-Identifier: GPL-2.0-or-later
"""Held-key layer: each tick the walker states the keys it wants down; this diffs them against what is
held and sends only the presses and releases. Names follow combat2.VK (W A S D, I J K L = right stick,
JUMP = NumPad2) plus SPRINT (L3, mapped to X as in run.py).

send(name, down) is injected: tests record calls; live use is `live_backend()`, which reuses follow.key
and so works in posted (D1_KEYS_POST=1) and focused mode alike. release_all() always runs on exit.
"""

VK = {'W': 0x57, 'A': 0x41, 'S': 0x53, 'D': 0x44, 'I': 0x49, 'J': 0x4A, 'K': 0x4B, 'L': 0x4C,
      'JUMP': 0x62, 'SPRINT': 0x58}


class KeyLayer:
    def __init__(self, send):
        self.send, self.held = send, set()

    def apply(self, desired):
        """Release held keys not in `desired`, then press the new ones. A failed send raises after the
        rest were tried, and the key is not marked held (a failed release stays held for release_all)."""
        desired = set(desired)
        bad = [k for k in desired if k not in VK]
        if bad:
            raise KeyError(f'unknown key {bad[0]}')
        errs = []
        for k in sorted(self.held - desired):
            try:
                self.send(k, False)
                self.held.discard(k)
            except RuntimeError as e:
                errs.append(e)
        for k in sorted(desired - self.held):
            try:
                self.send(k, True)
                self.held.add(k)
            except RuntimeError as e:
                errs.append(e)
        if errs:
            raise errs[0]

    def release_all(self):
        """Release every key we know, held or not (a press may have landed before a failed send)."""
        errs = []
        for k in VK:
            try:
                self.send(k, False)
            except RuntimeError as e:
                errs.append(e)
        self.held.clear()
        if errs:
            raise errs[0]

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.release_all()
        return False


def live_backend():
    """(send, focus) over follow.py's key(): posted or focused per D1_KEYS_POST. focus() brings the emulator
    forward in focused mode (as run.py does) and is a no-op in posted mode."""
    import importlib.util, os, sys
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    sys.path.insert(0, here)
    import routepaths  # noqa: F401  (puts tools/ps4_setup on sys.path)
    import d1_keys
    s = importlib.util.spec_from_file_location('follow', os.path.join(here, 'follow.py'))
    fo = importlib.util.module_from_spec(s)
    s.loader.exec_module(fo)

    def send(name, down):
        fo.key(VK[name], down)

    def focus():
        if not d1_keys.post_mode():
            fo.fight.pad('NumPad4')
    return send, focus
