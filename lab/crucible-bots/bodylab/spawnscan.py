# SPDX-License-Identifier: GPL-2.0-or-later
# ADDRESS PROVENANCE: every eboot address, offset and code site in this file is for build 56578 (the 01.33 eboot).
# Source: unverified. The PR (Broadcastsage #809) names no Ghidra export or capture; the author reports reading
# them from the client's code in one live lab session. Re-derive before trusting them (see README.md).
"""py job: find the map's spawn points fast. Your Guardian is dropped under the map (the kill volume gets it) N times;
each time the game respawns you, the spot and facing go into the spawn map (spawnmap.json: spawns + spawn_log).
Bots stand still meanwhile. args: N (default 30)"""
import os, sys, struct, time, math, json
HERE = os.path.dirname(os.path.abspath(__file__)); MOD = os.path.dirname(HERE)
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(MOD, 'lab')); sys.path.insert(0, os.path.join(MOD, 'director'))
import lab, actions, firetest, spawnmap, brain
g = lab.Game(); p = g.p
N = int(sys.argv[1]) if len(sys.argv) > 1 else 30
LOG = open(os.path.join(HERE, 'spawnscan.txt'), 'a')
def say(m):
    line = time.strftime('%H:%M:%S ') + m; print(line, flush=True); LOG.write(line + '\n'); LOG.flush()
smap = spawnmap.SpawnMap()
bots = [i for i in range(1, 12) if actions.pose(g, i) is not None or p.u(firetest.phantom.player0(g) + i * firetest.phantom.STRIDE + 0x644, 'I') != 0xFFFFFFFF]
act = actions.Actions(g, bots); act.install(); p.write(act.data, b'\x01')
for i in bots:
    act.set(i, [(0x04, 0), (0x20, 0.0), (0x24, 0.0), (0x70, 1.0), (0x34, 0), (0x38, 0), (0x78, 0), (0x80, 0)])
found = []
try:
    for k in range(N):
        me = actions.pose(g, 0)
        if not me:
            time.sleep(2); continue
        firetest.drop(g, 0)
        t0 = time.time()
        while time.time() - t0 < 15 and actions.pose(g, 0) is not None:
            time.sleep(0.1)
        dead = time.time()
        while time.time() - dead < 30 and actions.pose(g, 0) is None:
            time.sleep(0.1)
        time.sleep(0.5)
        pz = actions.pose(g, 0)
        if not pz:
            say(f'{k}: no respawn seen'); continue
        x, y, z, w = pz[1]
        yaw = math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z))
        poses = {i: (actions.pose(g, i) or [None])[0] for i in [0] + bots}
        new = all(math.dist(s[:3], pz[0]) >= 4 for s in smap.spawns)
        smap.add_spawn(pz[0], 0)
        smap.log.append({'t': time.strftime('%Y-%m-%d %H:%M:%S'), 'pos': [round(v, 2) for v in pz[0]], 'yaw': round(yaw, 3),
                         'dead_for': round(time.time() - dead, 1), 'scan': True,
                         'friends': [[round(v, 1) for v in xyz] for i, xyz in poses.items() if xyz and i and brain.team_of(i) == 0],
                         'enemies': [[round(v, 1) for v in xyz] for i, xyz in poses.items() if xyz and brain.team_of(i) == 1]})
        found.append(pz[0])
        say(f'{k}: spawned at {[round(v, 1) for v in pz[0]]} facing {yaw:+.2f} ({"NEW" if new else "known"}); spawn points now {len(smap.spawns)}')
        smap.save()
        # the game picks the same spot again while nothing changes: park an enemy bot on every spot it used, so the
        # next death has to go somewhere else (enemies near a spawn point keep the game from using it)
        enemies = [i for i in bots if brain.team_of(i) == 1]
        if enemies:
            e = enemies[k % len(enemies)]
            try:
                firetest.unlocalize(g, e)
                act.off(); act.uninstall()
                if actions.pose(g, e) is not None:
                    firetest.drop(g, e)
                    t1 = time.time()
                    while time.time() - t1 < 8 and actions.pose(g, e) is not None:
                        time.sleep(0.1)
                    time.sleep(7.0)     # 20:05: rebuilding 0.5 s after the death crashed the game (0x65B7F2); the brain waits 6 s
                firetest.phantom.spawn_body(g, e, lambda m: None, at=pz[0])
                say(f'   enemy bot {e} parked on that spot')
            except Exception as ex:  # noqa: BLE001
                say(f'   parking bot {e} failed: {ex}')
            finally:
                act.install(); p.write(act.data, b'\x01')
                for i in bots:
                    act.set(i, [(0x04, 0), (0x20, 0.0), (0x24, 0.0), (0x70, 1.0), (0x34, 0), (0x38, 0), (0x78, 0), (0x80, 0)])
            time.sleep(2)
            try:
                firetest.localize(g, e, lambda m: None); firetest.set_body_team(g, e, 1)
            except Exception:  # noqa: BLE001
                pass
        time.sleep(1.0)
finally:
    act.off(); act.uninstall()
    smap.save()
say(f'done: {len(smap.spawns)} spawn points known')
