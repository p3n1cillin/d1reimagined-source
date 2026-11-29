# SPDX-License-Identifier: GPL-2.0-or-later
"""Route graph over the game's own nav points, plus the walker's stuck-recovery decisions (56578).

    navgraph.py dump --out FILE [--radius 120]     capture `d1-world-probe navpoints --json` around the Guardian
    navgraph.py path --graph FILE [--route FILE] X,Y X,Y    print the shortest path between two world points (offline)

Everything but `dump` is pure (no input, no game memory), so tests feed it synthetic nav-point lists.
The dump holds positions read from the running game: keep it in the lab staging folder, never in the repo.
All numeric constants here are lab tuning (marked LAB), not game values.
"""
import argparse, heapq, json, math, os, subprocess, sys

# LAB: tuning, not measured game values.
LINK_R = 6.0            # metres in the ground plane between two nav points that share an edge
LINK_DZ = 1.0           # largest height step an edge may span
ROUTE_XY_TOL = 1.5      # a recorded route point this close (ground plane) to an edge speaks for that edge
ABOVE_FLOOR = 1.2       # standing this far over the expected floor counts as "on something"
FLOOR_WINDOW_S = 90.0   # the expected floor is the lowest z seen in this long
STAGES = ('backoff', 'strafe', 'stepoff', 'jump', 'replan')


# ---- graph ---------------------------------------------------------------------------------------

def dijkstra(adj, start, goal, banned=()):
    """Shortest node path start..goal in adj {n: {m: w}} avoiding the undirected edges in banned; None if none."""
    if start not in adj or goal not in adj:
        return None
    ban = {frozenset(e) for e in banned}
    dist, prev, q = {start: 0.0}, {}, [(0.0, start)]
    while q:
        d, n = heapq.heappop(q)
        if n == goal:
            break
        if d > dist.get(n, math.inf):
            continue
        for m, w in adj[n].items():
            if frozenset((n, m)) in ban:
                continue
            if d + w < dist.get(m, math.inf):
                dist[m], prev[m] = d + w, n
                heapq.heappush(q, (d + w, m))
    if goal not in dist:
        return None
    path = [goal]
    while path[-1] != start:
        path.append(prev[path[-1]])
    return path[::-1]


class Graph:
    def __init__(self):
        self.pos = {}      # id -> (x, y, z or None)
        self.adj = {}      # id -> {id: planar length}

    def add_node(self, n, x, y, z=None):
        self.pos[n] = (float(x), float(y), None if z is None else float(z))
        self.adj.setdefault(n, {})

    def add_edge(self, a, b):
        w = math.dist(self.pos[a][:2], self.pos[b][:2])
        self.adj[a][b] = self.adj[b][a] = w

    def remove_edge(self, a, b):
        self.adj[a].pop(b, None)
        self.adj[b].pop(a, None)

    def edges(self):
        return [(a, b) for a in self.adj for b in self.adj[a] if str(a) < str(b)]

    def nearest_node(self, xy, exclude=()):
        c = [n for n in self.pos if n not in exclude]
        return min(c, key=lambda n: math.dist(self.pos[n][:2], xy)) if c else None

    def shortest_path(self, from_xy, to_xy, banned=()):
        """Node ids from the node nearest from_xy to the node nearest to_xy; None when not connected."""
        return dijkstra(self.adj, self.nearest_node(from_xy), self.nearest_node(to_xy), banned)

    def path_points(self, path):
        return [self.pos[n][:2] for n in path]


def parse_navpoints(data):
    """[(id, x, y, z)] from a `d1-world-probe navpoints --json` dump (or its bare list); unreadable entries are skipped."""
    items = data.get('navpoints') if isinstance(data, dict) else data
    out = []
    for k, it in enumerate(items or []):
        p = it.get('position') if isinstance(it, dict) else None
        if not p or len(p) < 3 or not all(isinstance(v, (int, float)) and math.isfinite(v) for v in p[:3]):
            continue
        out.append((f'n{it.get("i", k)}', p[0], p[1], p[2]))
    return out


def build_graph(navpoints, r=LINK_R, max_dz=LINK_DZ):
    g = Graph()
    for n, x, y, z in navpoints:
        g.add_node(n, x, y, z)
    ids = list(g.pos)
    for i, a in enumerate(ids):
        for b in ids[i + 1:]:
            pa, pb = g.pos[a], g.pos[b]
            if math.dist(pa[:2], pb[:2]) <= r and abs(pa[2] - pb[2]) <= max_dz:
                g.add_edge(a, b)
    return g


def load_route(path):
    """A recorded walkable route: JSON list of [x, y, z, ...] (z optional)."""
    with open(path) as f:
        return [tuple(float(v) for v in p[:3]) for p in json.load(f)]


def contradicted(pa, pb, route, xy_tol=ROUTE_XY_TOL, max_dz=LINK_DZ):
    """True when a walked route runs through the edge pa-pb in the ground plane but at another height
    (every route point near the edge there is more than max_dz off the edge's height): the edge would join
    two floors the walker never joined (a walkway over a pit). Routes without z say nothing."""
    n = max(1, int(math.dist(pa[:2], pb[:2])))
    for k in range(n + 1):
        t = k / n
        x, y, z = pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t, pa[2] + (pb[2] - pa[2]) * t
        near = [p for p in route if len(p) > 2 and math.dist(p[:2], (x, y)) <= xy_tol]
        if near and all(abs(p[2] - z) > max_dz for p in near):
            return True
    return False


def drop_contradicted(g, route, **kw):
    gone = [(a, b) for a, b in g.edges()
            if g.pos[a][2] is not None and g.pos[b][2] is not None and contradicted(g.pos[a], g.pos[b], route, **kw)]
    for a, b in gone:
        g.remove_edge(a, b)
    return gone


def merge_hand(g, nodes, edges, link=LINK_R):
    """Add the hand-made nodes (name -> (x, y)) and edges; link each hand node to the nearest game nav
    point within `link` metres (hand nodes carry no height)."""
    game = list(g.pos)
    for name, (x, y) in nodes.items():
        g.add_node(name, x, y)
    for a, b in edges:
        g.add_edge(a, b)
    for name, (x, y) in nodes.items():
        c = [n for n in game if math.dist(g.pos[n][:2], (x, y)) <= link]
        if c:
            g.add_edge(name, min(c, key=lambda n: math.dist(g.pos[n][:2], (x, y))))
    return g


def failed_edge(g, path, here):
    """The edge of `path` whose segment passes nearest `here` (where the walker stuck); None for a one-node path."""
    best, bd = None, math.inf
    for a, b in zip(path, path[1:]):
        (ax, ay), (bx, by) = g.pos[a][:2], g.pos[b][:2]
        dx, dy = bx - ax, by - ay
        L2 = dx * dx + dy * dy
        t = 0.0 if L2 == 0 else max(0.0, min(1.0, ((here[0] - ax) * dx + (here[1] - ay) * dy) / L2))
        d = math.dist(here[:2], (ax + t * dx, ay + t * dy))
        if d < bd:
            best, bd = (a, b), d
    return best


def replan(g, here, goal_xy, banned):
    """Re-plan from the node nearest `here` that still reaches the goal with the failed edges excluded.
    Returns the node path, or None."""
    goal = g.nearest_node(goal_xy)
    tried = set()
    while True:
        s = g.nearest_node(here, exclude=tried)
        if s is None:
            return None
        p = dijkstra(g.adj, s, goal, banned) if s != goal or math.dist(here[:2], g.pos[s][:2]) <= LINK_R else None
        if p:
            return p
        tried.add(s)


# ---- stuck recovery decisions (pure) ---------------------------------------------------------------

class FloorTracker:
    """Expected floor height: the lowest z seen in the last FLOOR_WINDOW_S seconds (or the node's z when known)."""
    def __init__(self, window=FLOOR_WINDOW_S):
        self.window, self.s = window, []

    def add(self, t, z):
        self.s.append((t, z))
        self.s = [(a, b) for a, b in self.s if t - a <= self.window]

    def floor(self, node_z=None):
        if node_z is not None:
            return node_z
        return min((z for _, z in self.s), default=None)


def above_floor(z, floor_z, gap=ABOVE_FLOOR):
    return floor_z is not None and z - floor_z >= gap


def next_stage(attempt, on_something):
    """The recovery stage after `attempt` stages already tried this stuck spell, skipping 'stepoff' when the
    Guardian is not on something. Returns (stage, attempt_after) or (None, attempt) when everything is spent
    (the caller then reports stuck). 'replan' is a signal to the caller (nav.py), not a key action."""
    while attempt < len(STAGES):
        st = STAGES[attempt]
        attempt += 1
        if st == 'stepoff' and not on_something:
            continue
        return st, attempt
    return None, attempt


def stage_actions(stage, flip):
    """[(keys, ms)] to execute for a stage; flip alternates the strafe side per spell. Keys are combat2.VK names.
    Timings are LAB values; the jump is the by-hand one from d1-walk (Hold:W+NumPad2:900, Hold:W:1500)."""
    side, other = ('A', 'D') if flip % 2 == 0 else ('D', 'A')
    if stage == 'backoff':
        return [(('S',), 500)]
    if stage == 'strafe':
        return [((side,), 600)]
    if stage == 'stepoff':      # perpendicular to the route (we face along it), then forward off the edge
        return [((other,), 800), (('W',), 800)]
    if stage == 'jump':
        return [(('W', 'JUMP'), 900), (('W',), 1500)]
    return []


def execute(actions, key, sleep):
    """Run actions with key(name, down) and sleep(seconds); always releases what it pressed."""
    for keys, ms in actions:
        try:
            for k in keys:
                key(k, True)
            sleep(ms / 1000)
        finally:
            for k in keys:
                key(k, False)


# ---- command line ----------------------------------------------------------------------------------

def build_from_files(graph_json, route_json=None, hand=None):
    """Graph from a navpoints dump, minus edges a recorded route contradicts, merged with hand=(nodes, edges)."""
    with open(graph_json) as f:
        g = build_graph(parse_navpoints(json.load(f)))
    if route_json:
        drop_contradicted(g, load_route(route_json))
    if hand:
        merge_hand(g, *hand)
    return g


def dump(out, radius):
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import routepaths
    cmd = [sys.executable, str(routepaths.SETUP / 'd1-world-probe.py'), 'navpoints', '--json', '--near', str(radius)]
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    try:
        data = json.loads(r.stdout)
    except ValueError:
        print('dump failed:', (r.stdout + r.stderr).strip()[-300:])
        return 1
    if not isinstance(data.get('navpoints'), list):
        print('dump failed:', data.get('error') or 'nav points unreadable')
        return 1
    with open(out, 'w') as f:
        json.dump(data, f)
    print(f'{len(data["navpoints"])} nav points within {radius} m written to {out}')
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = ap.add_subparsers(dest='cmd', required=True)
    d = sub.add_parser('dump')
    d.add_argument('--out', required=True)
    d.add_argument('--radius', type=float, default=120, help='metres around the Guardian (the probe\'s --near)')
    p = sub.add_parser('path')
    p.add_argument('--graph', required=True)
    p.add_argument('--route')
    p.add_argument('a')
    p.add_argument('b')
    a = ap.parse_args(argv)
    if a.cmd == 'dump':
        return dump(a.out, a.radius)
    g = build_from_files(a.graph, a.route)
    path = g.shortest_path(tuple(map(float, a.a.split(','))), tuple(map(float, a.b.split(','))))
    print(' > '.join(f'{n}({g.pos[n][0]:.1f},{g.pos[n][1]:.1f})' for n in path) if path else 'no path')
    return 0 if path else 1


if __name__ == '__main__':
    sys.exit(main())
