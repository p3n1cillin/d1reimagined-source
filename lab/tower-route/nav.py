"""Graph navigation over positions the Guardian has actually walked (56578, native position).

    nav.py TARGET [--walk|--sprint] [--max-s 180] [--graph navpoints.json [--graph-only]] [--route FILE]
    nav.py TARGET --navmesh CACHE_DIR --steer smooth
TARGET is a node name (gate, garage, orange, corridor, fightroom, nux, bay, ship) or "x,y".
Finds the node nearest the current position, plans the shortest path (Dijkstra) and walks it with
run.py's continuous steering (--steer smooth: bot/walk.py's pure pursuit, same output and exit codes).
Each edge was walked successfully at least once; walk mode by default, because sprint taps have set off the arc pose. Exit 3 on a unit change (death).
--graph FILE: also route over the game's own nav points (FILE from `navgraph.py dump`), merged with the
hand nodes (--graph-only: the game's points only; a hand name then resolves to its nearest nav point).
--navmesh CACHE_DIR: plan over the game's own AI nav mesh instead (navmesh.py; fill the cache with
tools/ps4_setup/d1-navmesh.py extract), from the current position (with its height, so the right floor is
used) to the target, and walk the pulled-tight path with the chosen walker; no hand nodes needed. A stuck
walk is reported (no leg exclusion on the mesh).
When the walker reports stuck after its recovery (run.py, posted mode by default), the leg it stuck on is
excluded and the route is re-planned from the nearest node, up to MAX_REPLANS times.
"""
import argparse, importlib.util, math, os, re, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); import routepaths  # noqa: E402
import d1_keys  # noqa: E402
import navgraph  # noqa: E402

# name: (x, y). Edges below are undirected and were walked in sense40-sense42. The NUX doorway is
# crossed heading WSW (nux -> gap); (102.4, -539.3) is the room's corner and traps the walker.
NODES = {
    # Divide approach to the gate
    'd_entry': (349.0, -648.0), 'd_mid': (243.4, -621.4), 'drop2': (198.7, -575.6), 'pre_gate': (176.9, -585.9),
    'gate_out': (157.8, -602.6), 'gate': (146.2, -608.2),
    # garage interior
    'garage': (142.8, -606.1), 'garage_in': (131.4, -600.7), 'platform': (124.2, -597.9), 'plat_n': (123.1, -591.3),
    'north_door': (113.8, -579.6), 'bright': (121.4, -575.6), 'orange': (124.0, -574.0), 'or_n': (126.0, -571.5),
    # Dock 13
    'corridor': (132.2, -567.4), 'corr_e': (135.1, -564.0), 'corr_n': (134.9, -554.3), 'netroom': (133.6, -549.5),
    'net_w': (121.9, -549.2), 'fightroom': (117.0, -544.5), 'fr_nw': (115.6, -542.1), 'fr_n': (114.5, -540.5),
    'pass1': (111.0, -536.4), 'pass2': (109.0, -534.4), 'nux': (105.7, -536.0), 'gap': (100.6, -537.1),
    'bay_e': (95.2, -538.2), 'bay': (89.2, -540.0), 'bay_s': (90.0, -553.0), 'ship': (85.0, -560.0),
}
EDGES = [
    ('d_entry', 'd_mid'), ('d_mid', 'drop2'), ('drop2', 'pre_gate'), ('pre_gate', 'gate_out'), ('gate_out', 'gate'),
    ('gate', 'garage'), ('garage', 'garage_in'), ('garage_in', 'platform'), ('platform', 'plat_n'),
    ('plat_n', 'north_door'), ('north_door', 'bright'), ('bright', 'orange'), ('orange', 'or_n'), ('bright', 'or_n'),
    ('or_n', 'corridor'), ('corridor', 'corr_e'), ('corr_e', 'corr_n'), ('corr_n', 'netroom'), ('netroom', 'net_w'),
    ('net_w', 'fightroom'), ('fightroom', 'fr_nw'), ('fr_nw', 'fr_n'), ('fr_n', 'pass1'), ('pass1', 'pass2'),
    ('pass2', 'nux'), ('nux', 'gap'), ('gap', 'bay_e'), ('bay_e', 'bay'), ('bay', 'bay_s'), ('bay_s', 'ship'),
]
# The Divide leg between d_entry and pre_gate follows divide_crossing.json, not a straight line.
ROUTE_FILES = {('d_entry', 'd_mid'): 'divide_crossing.json', ('d_mid', 'drop2'): 'divide_crossing.json',
               ('drop2', 'pre_gate'): 'divide_crossing.json'}


def graph():
    adj = {n: [] for n in NODES}
    for a, b in EDGES:
        d = math.dist(NODES[a], NODES[b])
        adj[a].append((b, d)); adj[b].append((a, d))
    return {n: dict(v) for n, v in adj.items()}


def plan(start, goal, banned=()):
    path = navgraph.dijkstra(graph(), start, goal, banned)
    if path is None:
        raise KeyError(f'no path {start} -> {goal}')
    return path


def divide_points(a, b):
    import json
    r = json.load(open(routepaths.ROUTES / 'divide_crossing.json'))
    ia = min(range(len(r)), key=lambda k: math.dist(r[k][:2], NODES[a]))
    ib = min(range(len(r)), key=lambda k: math.dist(r[k][:2], NODES[b]))
    seg = r[ia:ib + 1] if ia <= ib else r[ib:ia + 1][::-1]
    return [tuple(p[:2]) for p in seg[::2]]


# Behind the NUX room's counter, just south of the trapping corner, is a pocket that hangar combat
# can push the Guardian into (sense65: 40 min of seeks went nowhere). Walking out is blocked on every
# side; it leaves by jumping east over the counter while walking, landing at about OVER.
POCKET, OVER = (103.8, -540.8), (107.2, -543.0)


def escape_pocket(w, c):
    import threading
    stop = threading.Event()
    def jumps():
        cmd = ['powershell', '-NoProfile', '-File', str(routepaths.PAD), '-Keys', 'Hold:NumPad2:300']
        if d1_keys.post_mode():
            cmd.append('-Post')
        while not stop.wait(1.2):
            subprocess.run(cmd, capture_output=True)
    t = threading.Thread(target=jumps, daemon=True); t.start()
    try:
        subprocess.run([sys.executable, '-u', os.path.join(HERE, 'run.py'), f'{OVER[0]},{OVER[1]}', '--max-s', '20',
                        '--tol', '1.5', '--walk'], capture_output=True, text=True, timeout=50)
    except subprocess.TimeoutExpired:
        pass
    stop.set(); t.join(5)
    subprocess.run([sys.executable, os.path.join(HERE, 'release.py')])
    here = w.position(c, None)[:2]
    print(f'pocket escape: now {here[0]:.1f},{here[1]:.1f}', flush=True)
    return here


MAX_REPLANS = 2   # LAB: re-plans after a stuck report, each excluding the leg it stuck on


def hand_plan(here, goal_xy, goal_name, banned):
    """Hand-node route: (node names, waypoints). banned: edges (pairs of names) not to use."""
    start = min(NODES, key=lambda n: math.dist(NODES[n], here))
    if start in ('nux', 'gap') and here[1] < -538.5:   # south of the doorway the counter is in the way
        start = 'fr_n'
    goal = goal_name if goal_name in NODES else min(NODES, key=lambda n: math.dist(NODES[n], goal_xy))
    path = plan(start, goal, banned)
    pts = []
    for x, y in zip(path, path[1:]):
        pts += divide_points(x, y) if (x, y) in ROUTE_FILES or (y, x) in ROUTE_FILES else [NODES[y]]
    if math.dist(here, NODES[start]) > 1.5:
        pts.insert(0, NODES[start])
    return path, pts


def graph_plan(g, here, goal_xy, banned):
    """Route over the game graph (merged with the hand nodes unless --graph-only): (node ids, waypoints)."""
    path = navgraph.replan(g, here, goal_xy, banned)
    if path is None:
        raise KeyError('no path over the nav-point graph')
    pts = []
    for x, y in zip(path, path[1:]):
        pts += divide_points(x, y) if (x, y) in ROUTE_FILES or (y, x) in ROUTE_FILES else [g.pos[y][:2]]
    if math.dist(here, g.pos[path[0]][:2]) > 1.5:
        pts.insert(0, g.pos[path[0]][:2])
    return path, pts


def blockers_path(a):
    """Where stuck points are remembered: next to the nav mesh cache, per layer."""
    return os.path.join(a.navmesh, f'blockers-layer{a.navmesh_layer}.json')


def mesh_plan(here3, goal_xy, a):
    """Route over the game's nav mesh from the current position: (description, xy points, walker spec).
    Only tiles within 150 m of the two ends are loaded (the mesh takes a few seconds per tile group)."""
    import navmesh
    pad = 150.0
    box = (min(here3[0], goal_xy[0]) - pad, min(here3[1], goal_xy[1]) - pad,
           max(here3[0], goal_xy[0]) + pad, max(here3[1], goal_xy[1]) + pad)
    try:
        mesh = navmesh.load_cache(a.navmesh, a.navmesh_layer, box, a.navmesh_bridge,
                                  built_dir=os.path.join(a.navmesh, 'built'))
        route = mesh.route(tuple(here3[:3]), tuple(goal_xy), margin=a.navmesh_margin,
                           avoid=navmesh.load_blockers(blockers_path(a)) if a.navmesh_learn else (),
                           door=a.navmesh_door)
    except navmesh.NoRoute as e:
        print(f'navmesh: no route: {e}', flush=True)
        sys.exit(1)
    pts = mesh.walk_points(route)[1:]
    label = ['navmesh', f'{len(route.polys)} polygons', f'{route.length:.0f} m']
    if route.bridges:
        label.append(f'{route.bridges} unchecked gap step(s)')
    return (label, [p[:2] for p in pts],
            navmesh.walker_spec(pts))


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('target'); ap.add_argument('--sprint', action='store_true')
    ap.add_argument('--max-s', type=float, default=180)
    ap.add_argument('--post', action='store_true', help='post keys to the emulator window, so it works with the desktop locked (D1_KEYS_POST=1)')
    ap.add_argument('--graph', help="nav-point dump from `navgraph.py dump`: route over the game's own nav points too")
    ap.add_argument('--graph-only', action='store_true', help="with --graph: use only the game's nav points, not the hand nodes")
    ap.add_argument('--route', help='with --graph: a recorded walkable route (JSON); edges it contradicts are dropped')
    ap.add_argument('--navmesh', metavar='CACHE_DIR', help="plan over the game's own nav mesh (tag cache from d1-navmesh.py extract)")
    ap.add_argument('--navmesh-layer', type=int, default=0, help='nav mesh layer (0 = on-foot player size, assumed)')
    ap.add_argument('--navmesh-margin', type=float, default=0.3,
                    help='m the planned line keeps from mesh corners (the smooth walker cuts inside corners, so more '
                         'clearance than the mesh itself may be needed)')
    ap.add_argument('--navmesh-door', type=float, default=0.0,
                    help='cross runs of mesh portals narrower than this many m (doors) on their axis; 0 = off')
    ap.add_argument('--navmesh-learn', action=argparse.BooleanOptionalAction, default=True,
                    help='remember where the walker needed a recovery (blockers-layer<N>.json next to the cache, permanent '
                         'until deleted) and keep the planned line clear of spots seen twice or more')
    ap.add_argument('--navmesh-bridge', type=float, default=4.0,
                    help='step across gaps (doors) of up to this many m between mesh islands; 0 = off. Gaps are not '
                         'checked for walls, so a thin wall between two floors at one height can be crossed on paper')
    ap.add_argument('--steer', choices=('run', 'smooth'), default='run',
                    help="walker: 'run' = run.py (default, unchanged); 'smooth' = bot/walk.py, pure pursuit with "
                         "continuous steering, sprint on straights and corner cutting (needs --sprint to sprint)")
    ap.add_argument('--recover', action=argparse.BooleanOptionalAction, default=None,
                    help='stuck recovery in the walker, and re-planning around a stuck leg (default: on in posted mode only)')
    a = ap.parse_args()
    if a.navmesh and a.steer != 'smooth':
        ap.error('--navmesh needs --steer smooth (run.py takes x,y points only and cannot jump or drop links)')
    if a.post:
        os.environ['D1_KEYS_POST'] = '1'
    recover = a.recover if a.recover is not None else d1_keys.post_mode()
    s = importlib.util.spec_from_file_location('w', routepaths.WALK); w = importlib.util.module_from_spec(s); s.loader.exec_module(w)
    c = w.Client(); c.native_unit = True
    here3 = w.position(c, None)
    here = here3[:2]
    if not a.navmesh and math.dist(here, POCKET) < 2.0:
        here = escape_pocket(w, c)
    if a.target in NODES:
        goal_xy = NODES[a.target]
    else:
        goal_xy = tuple(map(float, a.target.split(',')))
    # x,y,z: the planner uses z to pick the floor, and the smooth walker only reports done on that floor.
    goal_z = goal_xy[2] if len(goal_xy) > 2 else None
    g, mesh_spec = None, None
    if a.navmesh:
        import navmesh
    if a.graph:
        g = navgraph.build_from_files(a.graph, a.route, None if a.graph_only else (NODES, EDGES))
        goal_node = g.nearest_node(goal_xy[:2]) if a.graph_only or a.target not in NODES else a.target
    t0, banned, replans, retried_direct = time.time(), set(), 0, False
    while True:
        try:
            if a.navmesh:
                path, pts, mesh_spec = mesh_plan(here3, goal_xy, a)
            elif g is not None:
                path, pts = graph_plan(g, here, g.pos[goal_node][:2], banned)
            else:
                path, pts = hand_plan(here, goal_xy[:2], a.target, banned)
        except KeyError as e:
            if not banned: raise
            if retried_direct:
                print(f'recover: no other route ({e}); stuck', flush=True); sys.exit(1)
            # A corridor has no alternative leg: once, try the direct route again from where recovery left us
            # (hr6: "no path fr_n -> nux" after banning the only edge, while a retry would have got through).
            print(f'recover: no other route ({e}); retrying the direct route from here', flush=True)
            banned.clear()
            retried_direct = True
            continue
        print(f'from {here[0]:.1f},{here[1]:.1f} via {" > ".join(map(str, path))}', flush=True)
        left = a.max_s - (time.time() - t0)
        walker = os.path.join(HERE, 'bot', 'walk.py') if a.steer == 'smooth' else os.path.join(HERE, 'run.py')
        spec = mesh_spec if a.navmesh else ';'.join(f'{x},{y}' for x, y in pts)
        cmd = [sys.executable, '-u', walker, spec,
               '--max-s', str(left), '--tol', '1.5'] + ([] if a.sprint else ['--walk']) + (['--post'] if d1_keys.post_mode() else []) + (['--recover'] if a.recover else ['--no-recover'] if a.recover is False else [])
        if goal_z is not None and a.steer == 'smooth':
            cmd += ['--goal-z', str(goal_z)]
        # The walker honours --max-s; the margin only covers its startup. Never outlive our own caller.
        try:
            r = subprocess.run(cmd, capture_output=True, text=True, timeout=left + 30)
        except subprocess.TimeoutExpired:
            subprocess.run([sys.executable, os.path.join(HERE, 'release.py')])
            print('timeout: walker overran its budget and was stopped; keys released', flush=True)
            sys.exit(1)
        out = [l for l in r.stdout.splitlines() if not l.startswith('shadPS4')]
        for l in out:
            if l.startswith('path ') or (recover and l.startswith('recover:')): print(l, flush=True)
            if a.navmesh and a.navmesh_learn and l.startswith('recover:'):
                m = re.search(r' at (-?[0-9.]+),(-?[0-9.]+) z ', l)
                if m:
                    import navmesh
                    navmesh.add_blockers(blockers_path(a), [(float(m.group(1)), float(m.group(2)))])
        last = out[-1] if out else r.stderr[-300:]
        if not (recover and r.returncode == 0 and last.startswith('stuck') and replans < MAX_REPLANS
                and a.max_s - (time.time() - t0) > 15):
            print(last, flush=True)
            sys.exit(r.returncode)
        if a.navmesh:
            print(last, flush=True); sys.exit(r.returncode)
        # Stuck after every recovery stage: exclude the leg it stuck on and plan again from where it stands.
        here = w.position(c, None)[:2]
        replans += 1
        if g is not None:
            pg = g
            leg = navgraph.failed_edge(pg, path, here)
        else:
            pg = navgraph.Graph()
            for n, (x, y) in NODES.items(): pg.add_node(n, x, y)
            leg = navgraph.failed_edge(pg, path, here)
        if leg is None:
            print(last, flush=True); sys.exit(r.returncode)
        banned.add(frozenset(leg))
        print(f'recover: replan {replans}: leg {leg[0]} > {leg[1]} excluded, now at {here[0]:.1f},{here[1]:.1f}', flush=True)


if __name__ == '__main__':
    main()
