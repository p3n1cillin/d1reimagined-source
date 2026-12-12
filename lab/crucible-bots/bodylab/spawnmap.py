# SPDX-License-Identifier: GPL-2.0-or-later
"""Spawn zones for the bots, learned from the map as it is played (crucible-bots).

- Floor points: every player's position, sampled every 0.5 s while the height is steady, kept on a 2 m grid.
- Native spawns: each time YOU come back after a death, the game put you somewhere it considers a spawn: kept as a
  spawn point (the game's own spawn logic picks them, so they are real spawn rooms).
- Choosing a spot for a bot of team T (what Destiny does): among the spawn points (or, until there are 3, the floor
  points), the one farthest from living enemies and close to living teammates; never within 12 m of an enemy if
  anything else exists. A zone the enemy has walked into stops being chosen and the team spawns elsewhere: zones
  flip by themselves.
Saved to bodylab/spawnmap.json (per map key)."""
import json, math, os, random, time
HERE = os.path.dirname(os.path.abspath(__file__))
FILE = os.path.join(HERE, 'spawnmap.json')


class SpawnMap:
    def __init__(self, key='default'):
        self.key = key
        try:
            allm = json.load(open(FILE))
        except (OSError, ValueError):
            allm = {}
        m = allm.get(key, {})
        self.floor = {tuple(k.split(',')): v for k, v in m.get('floor', {}).items()}   # (gx, gy) -> [x, y, z, n]
        self.spawns = m.get('spawns', [])        # [x, y, z, team_seen]
        self.log = m.get('spawn_log', [])        # your native spawns with facing and everyone's positions
        self.last = {}                            # player -> (t, xyz)
        self.t = 0.0
        self.p0_gone = None

    def cell(self, xyz):
        return (str(int(xyz[0] // 2)), str(int(xyz[1] // 2)))

    def observe(self, now, poses, yaw0=None, team_of=None):
        """poses: {player: xyz or None}. Call often; samples every 0.5 s. yaw0: your facing (for spawn rotation)."""
        p0 = poses.get(0)
        if p0 is None and self.p0_gone is None:
            self.p0_gone = now
        elif p0 is not None and self.p0_gone is not None:
            if now - self.p0_gone > 1.0:          # you were dead (no body) and are back: a native spawn
                self.add_spawn(p0, 0)
                # 19:23: every native spawn of yours is kept with its facing and where everyone was, so the spawn
                # rules (zones, flips when enemies hold them) can be learned from the game itself
                friends = [[round(v, 1) for v in xyz] for i, xyz in poses.items() if xyz and i and team_of and team_of(i) == 0]
                enemies = [[round(v, 1) for v in xyz] for i, xyz in poses.items() if xyz and team_of and team_of(i) == 1]
                self.log.append({'t': time.strftime('%Y-%m-%d %H:%M:%S'), 'pos': [round(v, 2) for v in p0],
                                 'yaw': None if yaw0 is None else round(yaw0, 3), 'dead_for': round(now - self.p0_gone, 1),
                                 'friends': friends, 'enemies': enemies})
            self.p0_gone = None
        if now - self.t < 0.5:
            return
        self.t = now
        for i, xyz in poses.items():
            if xyz is None:
                continue
            prev = self.last.get(i)
            self.last[i] = (now, xyz)
            if prev and abs(prev[1][2] - xyz[2]) < 0.15 and math.dist(prev[1][:2], xyz[:2]) < 6:
                c = self.cell(xyz)
                v = self.floor.get(c)
                if v:
                    v[3] += 1
                else:
                    self.floor[c] = [round(xyz[0], 2), round(xyz[1], 2), round(xyz[2], 2), 1]

    def add_spawn(self, xyz, team):
        for s in self.spawns:
            if math.dist(s[:3], xyz) < 4:
                return
        self.spawns.append([round(xyz[0], 2), round(xyz[1], 2), round(xyz[2], 2), team])

    def candidates(self):
        if len(self.spawns) >= 3:
            return [s[:3] for s in self.spawns]
        pts = [v[:3] for v in self.floor.values() if v[3] >= 3]
        return pts + [s[:3] for s in self.spawns]

    def choose(self, team, players, team_of):
        """players: {i: xyz} of living players. -> (x, y, z) or None (no map knowledge yet)."""
        c = self.candidates()
        if len(c) < 3:
            return None
        enemies = [xyz for i, xyz in players.items() if team_of(i) != team]
        friends = [xyz for i, xyz in players.items() if team_of(i) == team]
        scored = []
        for pt in c:
            de = min((math.dist(pt, e) for e in enemies), default=60.0)
            df = min((math.dist(pt, f) for f in friends), default=20.0)
            score = min(de, 45.0) - 0.25 * min(df, 40.0) + random.uniform(0, 3)
            if de < 12:
                score -= 100
            scored.append((score, pt))
        scored.sort(reverse=True)
        return random.choice(scored[:3])[1]

    def save(self):
        try:
            allm = json.load(open(FILE))
        except (OSError, ValueError):
            allm = {}
        allm[self.key] = {'floor': {','.join(k): v for k, v in self.floor.items()}, 'spawns': self.spawns, 'spawn_log': self.log[-2000:],
                          'saved': time.strftime('%Y-%m-%d %H:%M:%S')}
        json.dump(allm, open(FILE, 'w'))
