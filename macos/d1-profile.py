#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Resolve a D1 launch profile (ps4/profiles/*.env, tools/launcher/session-*.env) for macOS.

The format is the one tools/ps4_setup/d1-full-game.ps1 reads (documented at the top of
ps4/profiles/lab-base.env): @include FILE, [launch] [server] [sidecar] [emulator] sections,
KEY=VALUE (empty unsets), ?KEY=VALUE (optional knob), ${NAME} for a [launch] value or a location,
${env:NAME} for an environment variable. Later lines win, per section.

On macOS the server binaries have no .exe suffix, so a value ending in .exe has it removed.

    python3 d1-profile.py PROFILE OUTDIR KEY=PATH...   (locations: REPO FIXTURES RUN BIN STAGING ...)

Writes OUTDIR/launch.env, server.env, sidecar.env and emulator.env (KEY=VALUE lines; an empty value
means "unset this knob"), and prints a one-line summary.
"""

import os
import re
import sys
from pathlib import Path

SECTIONS = ("launch", "server", "sidecar", "emulator")
LINE = re.compile(r"^(\?)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$")


def read(path: Path, knobs: dict, chain: list):
    path = path.resolve()
    if path in chain:
        raise SystemExit(f"profile include cycle at {path}")
    chain.append(path)
    section = None
    for n, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("@include"):
            read(path.parent / line.split(None, 1)[1].strip(), knobs, chain)
            continue
        m = re.fullmatch(r"\[([a-z]+)\]", line)
        if m:
            if m.group(1) not in SECTIONS:
                raise SystemExit(f"{path}:{n}: unknown section [{m.group(1)}]")
            section = m.group(1)
            continue
        m = LINE.match(line)
        if not m:
            raise SystemExit(f"{path}:{n}: not KEY=VALUE: {line}")
        if section is None:
            raise SystemExit(f"{path}:{n}: {m.group(2)} is outside a section")
        knobs[(section, m.group(2))] = m.group(3).strip()


def expand(value: str, names: dict) -> str:
    def sub(m):
        name = m.group(1)
        if name.startswith("env:"):
            return os.environ.get(name[4:], "")
        if name not in names:
            raise SystemExit(f"unknown placeholder ${{{name}}} in {value!r}")
        return names[name]
    out = re.sub(r"\$\{([^}]+)\}", sub, value)
    if out.endswith(".exe"):
        out = out[:-4]
    return out


def main(argv):
    if len(argv) < 3:
        print(__doc__.strip().splitlines()[-6].strip(), file=sys.stderr)
        return 2
    profile, outdir = Path(argv[1]), Path(argv[2])
    names = dict(a.split("=", 1) for a in argv[3:])
    knobs, chain = {}, []
    read(profile, knobs, chain)
    # [launch] values first: the other sections may name them.
    for (sec, key), raw in list(knobs.items()):
        if sec == "launch":
            names[key] = expand(raw, names)
    outdir.mkdir(parents=True, exist_ok=True)
    counts = {}
    for sec in SECTIONS:
        rows = [f"{key}={names[key] if sec == 'launch' else expand(raw, names)}"
                for (s, key), raw in knobs.items() if s == sec]
        (outdir / f"{sec}.env").write_text("\n".join(rows) + ("\n" if rows else ""))
        counts[sec] = len(rows)
    print(f"profile {profile.name} ({' <- '.join(p.name for p in chain)}): "
          + ", ".join(f"{counts[s]} {s}" for s in SECTIONS))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
