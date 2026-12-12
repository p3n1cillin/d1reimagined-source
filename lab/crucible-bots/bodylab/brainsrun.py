# SPDX-License-Identifier: GPL-2.0-or-later
# ADDRESS PROVENANCE: every eboot address, offset and code site in this file is for build 56578 (the 01.33 eboot).
# Source: unverified. The PR (Broadcastsage #809) names no Ghidra export or capture; the author reports reading
# them from the client's code in one live lab session. Re-derive before trusting them (see README.md).
"""py job: on the open game: localize bots 1-5 and run the brains for N s (default 300). Log -> auto-run.txt style lines."""
import os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); MOD = os.path.dirname(HERE)
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(MOD, 'lab')); sys.path.insert(0, os.path.join(MOD, 'director'))
import lab, brain, firetest, phantom
g = lab.Game()
log = open(os.path.join(HERE, 'brainsrun.txt'), 'a')
def say(m):
    line = time.strftime('%H:%M:%S ') + m
    print(line); log.write(line + '\n'); log.flush()
r0 = phantom.player0(g); me = g.p.read(r0 + 0x620, 8)
BOTS = [i for i in range(1, 12) if g.p.u(r0 + i * phantom.STRIDE + 0x1660, 'I') != 0xFFFFFFFF]   # every added bot
for i in BOTS:
    own = bytearray(me); own[6] = i; own[7] = 0x40
    firetest.LOCALIZED[i] = bytes(own)
    firetest.localize(g, i, say)
say(f'bots {BOTS}')
brain.run_team(g, BOTS, say, float(sys.argv[1]) if len(sys.argv) > 1 else 300)
