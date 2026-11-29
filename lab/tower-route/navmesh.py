# SPDX-License-Identifier: GPL-2.0-or-later
"""Route over Destiny 1's own AI navigation mesh (56578), the polygons its enemies path on.

The decoder lives in tools/ps4_setup/d1-navmesh.py (one implementation of the format); `d1-navmesh.py
extract` fills a cache folder from the user's own packages. This module loads the cached tiles, joins
polygons into a graph (shared vertex-index edges inside a tile, coincident edges across tiles, the tile's
jump/drop links between islands), plans
with A* over polygons (edge-midpoint costs), pulls the corridor tight with the simple stupid funnel
algorithm and hands bot/walk.py a list of points with z taken from the polygon planes.

    python navmesh.py CACHE_DIR FROM TO [--layer 0]        (FROM/TO: x,y[,z]) prints the route

Layer 0 is taken to be the on-foot player size (an assumption, not yet checked in game).
Pure Python; the mesh holds a few thousand polygons per tile.
"""
import hashlib
import heapq
import importlib.util
import math
import os
import pickle
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SEAM_TOL = 0.5       # LAB: tile seams and T-junctions: edges this close (m) in xy count as the same edge
SEAM_DZ = 1.5        # LAB: ... and this close in z
SEAM_MIN = 0.1       # LAB: shortest overlap (m) that joins two polygons
FLOOR_DZ = 2.0       # |dz| a polygon may differ from the asked position to count as underfoot
SNAP_R = 8.0         # m an off-mesh start or goal may be snapped to the nearest polygon
CELL = 8.0           # m, spatial index cell
BRIDGE_GAP = 4.0     # LAB: m of gap between two islands (a door, a threshold) that the walker may step across
BRIDGE_DZ = 1.5      # LAB: ... when the floors there are this close in height
BRIDGE_COST = 2.0    # LAB: m a bridge is worth, so it is used only when it saves a detour
LINK_COST = 8.0      # LAB: m of walking a link (jump or drop) is worth, so links are taken only when they help
DOOR_LEAD = 1.2     # LAB: m before and after a narrow door where the line is put on the door's axis
DOOR_LINK = 1.5     # LAB: m between the middles of two narrow portals that belong to one door
DOOR_SPAN = 4.0     # LAB: a run of narrow portals longer than this is a corridor (margin handles it), not a door
BLOCKER_COST = 10.0  # LAB: m added to a step whose crossing is within a blocker's radius
BLOCKER_SEEN = 2     # LAB: a stuck spot counts as a blocker once seen this often (one stall may be an enemy)
BLOCKER_MAX = 200    # LAB: the file keeps at most this many spots (the oldest go first)
BLOCKER_MERGE = 1.0  # LAB: m within which a new stuck spot counts as another sighting of a kept one
BLOCKER_R = 1.5     # LAB: m the planned line keeps from a remembered stuck point (nm4: the walker stuck
                    #      at the same two hangar spots on every pass; the AI mesh calls them walkable)
CORNER_NARROW_M = 0.05   # a resampled point this close to a funnel corner is that corner (walk_points)
MARGIN = 0.3         # m the path keeps from polygon corners (portal ends are pulled in by this)


class NoRoute(Exception):
    pass


def _decoder():
    mod = sys.modules.get('d1_navmesh_decoder')
    if mod is None:
        path = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'tools', 'ps4_setup', 'd1-navmesh.py')
        spec = importlib.util.spec_from_file_location('d1_navmesh_decoder', path)
        mod = importlib.util.module_from_spec(spec)
        sys.modules['d1_navmesh_decoder'] = mod
        spec.loader.exec_module(mod)
    return mod


def cross(o, a, b):
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])


class Tile:
    def __init__(self, name, verts, polys, links=()):
        """links: dicts with src, dst (polygon indices) and a, b (source and destination edge, two 3D points each)."""
        self.name, self.verts, self.polys, self.links = name, verts, polys, list(links)
        xs, ys = [v[0] for v in verts], [v[1] for v in verts]
        self.bounds = (min(xs), min(ys), max(xs), max(ys))


class Route:
    def __init__(self, points, polys, length, jumps=(), bridges=0):
        """jumps: indices i of points where the leg i -> i+1 is a link (jump or drop), not walked.
        bridges: how many gaps between mesh islands the route steps across (unchecked: may be a wall)."""
        self.points, self.polys, self.length, self.jumps = points, polys, length, frozenset(jumps)
        self.bridges = bridges

    def dense(self, spacing=1.0, flags=False):
        """The polyline resampled every `spacing` m (z interpolated along it); link legs are not sampled.
        flags=True returns (x, y, z, jump) with jump set on the point a link leaves from."""
        out = [tuple(self.points[0]) + (0,)]
        for k, (a, b) in enumerate(zip(self.points, self.points[1:])):
            if k in self.jumps:
                out[-1] = out[-1][:3] + (1,)
                out.append(tuple(b) + (0,))
                continue
            n = max(1, int(math.dist(a[:2], b[:2]) / spacing))
            out += [tuple(a[j] + (b[j] - a[j]) * i / n for j in range(3)) + (0,) for i in range(1, n + 1)]
        return out if flags else [p[:3] for p in out]


class NavMesh:
    def __init__(self, tiles, bridge=BRIDGE_GAP):
        """bridge: largest gap (m) between two islands of the static mesh that is stepped across, 0 for none."""
        self.tiles = list(tiles)
        self.polys = []        # per polygon: list of (x, y, z)
        self.tile_of = []
        for ti, t in enumerate(self.tiles):
            for p in t.polys:
                self.polys.append([t.verts[i] for i in p])
                self.tile_of.append(ti)
        self.cent = [(sum(v[0] for v in p) / len(p), sum(v[1] for v in p) / len(p), sum(v[2] for v in p) / len(p))
                     for p in self.polys]
        self.adj = [[] for _ in self.polys]   # (neighbour, a, b): the shared segment, 3D points
        self.n_links = 0
        self.jump = [[] for _ in self.polys]  # (destination, from point, to point, kind): kind 'link' (one-way, jump or drop) or 'bridge'
        self._edge_points = []   # (polygon, vertex) on an edge only one polygon uses
        self._link()
        base = 0
        for t in self.tiles:
            for lk in t.links:
                a = tuple((lk['a'][0][k] + lk['a'][1][k]) / 2 for k in range(3))
                b = tuple((lk['b'][0][k] + lk['b'][1][k]) / 2 for k in range(3))
                self.jump[base + lk['src']].append((base + lk['dst'], a, b, 'link'))
                self.n_links += 1
            base += len(t.polys)
        self._grid = {}
        self._bbox = []
        for i, p in enumerate(self.polys):
            x0, x1 = min(v[0] for v in p), max(v[0] for v in p)
            y0, y1 = min(v[1] for v in p), max(v[1] for v in p)
            self._bbox.append((x0, y0, x1, y1))
            for cx in range(int(x0 // CELL), int(x1 // CELL) + 1):
                for cy in range(int(y0 // CELL), int(y1 // CELL) + 1):
                    self._grid.setdefault((cx, cy), []).append(i)
        if len(self.tiles) > 1:
            self._link_overlaps()
        self.islands = self._islands()
        if bridge > 0:
            self._bridge(bridge)

    # --- graph ---------------------------------------------------------------------------------
    def _add(self, i, j, a, b):
        self.adj[i].append((j, a, b))
        self.adj[j].append((i, a, b))
        self.n_links += 1

    def _link(self):
        boundary = []          # (poly, a, b) edges used by one polygon only
        base = 0
        for t in self.tiles:
            edges = {}
            for li, p in enumerate(t.polys):
                n = len(p)
                for k in range(n):
                    a, b = p[k], p[(k + 1) % n]
                    edges.setdefault((min(a, b), max(a, b)), []).append((base + li, a, b))
            for (a, b), users in edges.items():
                ids = sorted({u[0] for u in users})
                if len(ids) == 1 and len(users) == 1:
                    boundary.append((users[0][0], t.verts[users[0][1]], t.verts[users[0][2]]))
                    self._edge_points += [(users[0][0], t.verts[users[0][1]]), (users[0][0], t.verts[users[0][2]])]
                for x in range(len(ids)):
                    for y in range(x + 1, len(ids)):
                        self._add(ids[x], ids[y], t.verts[a], t.verts[b])
            base += len(t.polys)
        self._link_seams(boundary)

    def _link_seams(self, boundary):
        """Join boundary edges that lie on one line (tile seams, T-junctions): the overlap is the portal."""
        grid = {}
        for e, (_, a, b) in enumerate(boundary):
            for cx in range(int((min(a[0], b[0]) - SEAM_TOL) // CELL), int((max(a[0], b[0]) + SEAM_TOL) // CELL) + 1):
                for cy in range(int((min(a[1], b[1]) - SEAM_TOL) // CELL), int((max(a[1], b[1]) + SEAM_TOL) // CELL) + 1):
                    grid.setdefault((cx, cy), []).append(e)
        seen = set()
        for cell in grid.values():
            for x in range(len(cell)):
                for y in range(x + 1, len(cell)):
                    e1, e2 = cell[x], cell[y]
                    if (e1, e2) in seen:
                        continue
                    seen.add((e1, e2))
                    p1, a1, b1 = boundary[e1]
                    p2, a2, b2 = boundary[e2]
                    if p1 == p2:
                        continue
                    seg = self._overlap(a1, b1, a2, b2)
                    if seg is None:
                        continue
                    # one polygon on each side of the line (a duplicate lying over another is not a seam)
                    s1 = cross(a1, b1, self.cent[p1]) > 0
                    s2 = cross(a1, b1, self.cent[p2]) > 0
                    if s1 != s2:
                        self._add(p1, p2, seg[0], seg[1])

    def _islands(self):
        """Island id per polygon: polygons joined by shared edges, seams and overlaps (not by links)."""
        isl = [-1] * len(self.polys)
        n = 0
        for i in range(len(self.polys)):
            if isl[i] >= 0:
                continue
            isl[i] = n
            stack = [i]
            while stack:
                u = stack.pop()
                for v, _, _ in self.adj[u]:
                    if isl[v] < 0:
                        isl[v] = n
                        stack.append(v)
            n += 1
        self.n_islands = n
        return isl

    def _bridge(self, gap):
        """Doors and the like are not in the static mesh, so the floor is cut into islands where they stand.
        Join two islands across a gap of at most `gap` m (xy) where the floors are within BRIDGE_DZ in height:
        the nearest such pair of points per island pair and 32 m cell, both ways."""
        best, seen = {}, set()
        for i, v in self._edge_points:
            if v in seen:
                continue
            seen.add(v)
            isl = self.islands[i]
            near = set()
            for gx in range(int((v[0] - gap) // CELL), int((v[0] + gap) // CELL) + 1):
                for gy in range(int((v[1] - gap) // CELL), int((v[1] + gap) // CELL) + 1):
                    near.update(j for j in self._grid.get((gx, gy), ()) if self.islands[j] != isl)
            for j in near:
                x0, y0, x1, y1 = self._bbox[j]
                if v[0] < x0 - gap or v[0] > x1 + gap or v[1] < y0 - gap or v[1] > y1 + gap:
                    continue
                if self._inside(self.polys[j], v[0], v[1]):
                    d, pt = 0.0, (v[0], v[1])
                else:
                    d, pt = self._nearest_on_edge(self.polys[j], v[0], v[1])
                if d > gap:
                    continue
                pz = self.poly_z(self.polys[j], pt[0], pt[1])
                if abs(pz - v[2]) > BRIDGE_DZ:
                    continue
                a, b = sorted((isl, self.islands[j]))
                key = (a, b, int(v[0] // 32), int(v[1] // 32))
                if key not in best or d < best[key][0]:
                    best[key] = (d, i, j, v, (pt[0], pt[1], pz))
        for d, i, j, a, b in best.values():
            self.jump[i].append((j, a, b, 'bridge'))
            self.jump[j].append((i, b, a, 'bridge'))
            self.n_links += 1

    def _link_overlaps(self):
        """Cells overlap their neighbours, so the same floor is meshed twice with different polygons and
        no shared edges. Join polygons of different tiles that overlap in xy at the same height; the
        portal is one point inside both (the walker passes through it)."""
        seen = set()
        for cell in self._grid.values():
            for x in range(len(cell)):
                for y in range(x + 1, len(cell)):
                    i, j = cell[x], cell[y]
                    if self.tile_of[i] == self.tile_of[j] or (i, j) in seen:
                        continue
                    seen.add((i, j))
                    pt = self._common_point(i, j)
                    if pt is not None:
                        self._add(i, j, pt, pt)

    def _common_point(self, i, j):
        pi, pj = self.polys[i], self.polys[j]
        for a, b, c in ((pi, pj, self.cent[i]), (pj, pi, self.cent[j])):
            cands = [c] + [tuple((c[k] + v[k]) / 2 for k in range(3)) for v in a]   # centroid, then points toward corners
            for q in cands:
                if self._inside(a, q[0], q[1]) and self._inside(b, q[0], q[1]):
                    za, zb = self.poly_z(a, q[0], q[1]), self.poly_z(b, q[0], q[1])
                    if abs(za - zb) <= SEAM_DZ:
                        return (q[0], q[1], (za + zb) / 2)
        return None

    @staticmethod
    def _overlap(a1, b1, a2, b2):
        """The part of edge 1 that edge 2 lies on (xy distance <= SEAM_TOL, z within SEAM_DZ), or None."""
        dx, dy = b1[0] - a1[0], b1[1] - a1[1]
        ln = math.hypot(dx, dy)
        if ln < 1e-6:
            return None
        ux, uy = dx / ln, dy / ln
        ts = []
        for q in (a2, b2):
            qx, qy = q[0] - a1[0], q[1] - a1[1]
            if abs(qx * uy - qy * ux) > SEAM_TOL:
                return None
            ts.append(qx * ux + qy * uy)
        lo, hi = max(0.0, min(ts)), min(ln, max(ts))
        if hi - lo < SEAM_MIN:
            return None
        pts = [tuple(a1[k] + (b1[k] - a1[k]) * t / ln for k in range(3)) for t in (lo, hi)]
        for q in (a2, b2):                      # the same height at the same place
            t = min(max(((q[0] - a1[0]) * ux + (q[1] - a1[1]) * uy), 0.0), ln)
            if abs(a1[2] + (b1[2] - a1[2]) * t / ln - q[2]) > SEAM_DZ:
                return None
        return pts[0], pts[1]

    # --- locating ------------------------------------------------------------------------------
    @staticmethod
    def poly_z(poly, x, y):
        """Height of the polygon's plane at (x, y); the mean height if the plane is (nearly) vertical."""
        nx = ny = nz = 0.0
        for k in range(len(poly)):
            p, q = poly[k], poly[(k + 1) % len(poly)]
            nx += (p[1] - q[1]) * (p[2] + q[2])
            ny += (p[2] - q[2]) * (p[0] + q[0])
            nz += (p[0] - q[0]) * (p[1] + q[1])
        if abs(nz) < 1e-6 * (abs(nx) + abs(ny) + 1.0):
            return sum(v[2] for v in poly) / len(poly)
        p0 = poly[0]
        return p0[2] - (nx * (x - p0[0]) + ny * (y - p0[1])) / nz

    @staticmethod
    def _inside(poly, x, y):
        c, n = False, len(poly)
        for k in range(n):
            x1, y1, x2, y2 = poly[k][0], poly[k][1], poly[(k + 1) % n][0], poly[(k + 1) % n][1]
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                c = not c
        return c

    @staticmethod
    def _nearest_on_edge(poly, x, y):
        best, n = (1e18, None), len(poly)
        for k in range(n):
            a, b = poly[k], poly[(k + 1) % n]
            dx, dy = b[0] - a[0], b[1] - a[1]
            t = 0.0 if dx == dy == 0 else min(1.0, max(0.0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)))
            px, py = a[0] + dx * t, a[1] + dy * t
            d = math.hypot(x - px, y - py)
            if d < best[0]:
                best = (d, (px, py))
        return best

    def locate_all(self, x, y, z=None, snap=SNAP_R, limit=4):
        """Candidate floors under the point, best first: [(polygon, (x, y, z) on it)], one per distinct floor
        height. A polygon counts if it is under (x, y) and within FLOOR_DZ of z (any height if z is None), else
        if it is within `snap` m in xy and no polygon is under the point. Empty if there is none."""
        found = []
        reach = int(snap // CELL) + 1
        cx, cy = int(x // CELL), int(y // CELL)
        seen = set()
        for ring in range(reach + 1):
            for gx in range(cx - ring, cx + ring + 1):
                for gy in range(cy - ring, cy + ring + 1):
                    if max(abs(gx - cx), abs(gy - cy)) != ring:
                        continue
                    for i in self._grid.get((gx, gy), ()):
                        if i in seen:
                            continue
                        seen.add(i)
                        poly = self.polys[i]
                        if self._inside(poly, x, y):
                            d, pt = 0.0, (x, y)
                        else:
                            d, pt = self._nearest_on_edge(poly, x, y)
                            if d > snap:
                                continue
                        pz = self.poly_z(poly, pt[0], pt[1])
                        dz = 0.0 if z is None else abs(pz - z)
                        if dz <= FLOOR_DZ:
                            found.append((d, dz, i, (pt[0], pt[1], pz)))
            if found and min(f[0] for f in found) <= ring * CELL:
                break
        found.sort(key=lambda f: (f[0], f[1]))
        out = []
        for d, dz, i, pt in found:
            if d > found[0][0] + 1.0:
                break
            if all(abs(pt[2] - q[1][2]) > 1.5 for q in out):
                out.append((i, pt))
                if len(out) == limit:
                    break
        return out

    def locate(self, x, y, z=None, snap=SNAP_R):
        """(polygon, (x, y, z) on it) of the best floor under the point (see locate_all), or None."""
        c = self.locate_all(x, y, z, snap, 1)
        return c[0] if c else None

    # --- planning ------------------------------------------------------------------------------
    def corridor(self, start_poly, start_pt, goal_poly, goal_pt, avoid=()):
        """A* over polygons; the cost of a step is the distance between the portal midpoints it passes
        (a link costs the walk to it plus LINK_COST). Returns (polygon ids, the crossing at each hop, cost) or None;
        a crossing is ('portal', a, b), ('link', from, to) or ('bridge', from, to)."""
        if start_poly == goal_poly:
            return [start_poly], [], math.dist(start_pt, goal_pt)
        pos = {start_poly: start_pt}
        g = {start_poly: 0.0}
        prev = {}
        heap = [(math.dist(start_pt, goal_pt), 0.0, start_poly)]
        done = set()
        while heap:
            _, gc, cur = heapq.heappop(heap)
            if cur in done:
                continue
            done.add(cur)
            if cur == goal_poly:
                out, segs = [cur], []
                while out[-1] in prev:
                    p, seg = prev[out[-1]]
                    out.append(p)
                    segs.append(seg)
                return out[::-1], segs[::-1], gc
            steps = [(nb, ('portal', a, b), tuple((a[k] + b[k]) / 2 for k in range(3))) for nb, a, b in self.adj[cur]]
            steps += [(nb, (kind, a, b), b) for nb, a, b, kind in self.jump[cur]]
            for nb, seg, m in steps:
                if nb in done:
                    continue
                if seg[0] != 'portal':   # walk to the link's start, cross, continue from its end
                    ng = gc + math.dist(pos[cur], seg[1]) + math.dist(seg[1], seg[2]) + (
                        LINK_COST if seg[0] == 'link' else BRIDGE_COST)
                else:
                    ng = gc + math.dist(pos[cur], m)
                if avoid and any(math.dist(m[:2], (ax, ay)) < r for ax, ay, r in avoid):
                    ng += BLOCKER_COST
                if nb == goal_poly:
                    ng += math.dist(m, goal_pt)
                if ng < g.get(nb, 1e18) - 1e-9:
                    g[nb] = ng
                    pos[nb] = goal_pt if nb == goal_poly else m
                    prev[nb] = (cur, seg)
                    h = 0.0 if nb == goal_poly else math.dist(m, goal_pt)
                    heapq.heappush(heap, (ng + h, ng, nb))
        return None

    def portals(self, corr, segs, margin=MARGIN, avoid=()):
        """(left, right) 3D portal ends along the corridor, oriented for travel (left = counter-clockwise)."""
        out = []
        for (i, j), (_, a, b) in zip(zip(corr, corr[1:]), segs):
            ci, cj = self.cent[i], self.cent[j]
            dx, dy = cj[0] - ci[0], cj[1] - ci[1]
            if dx * (a[1] - ci[1]) - dy * (a[0] - ci[0]) >= dx * (b[1] - ci[1]) - dy * (b[0] - ci[0]):
                left, right = a, b
            else:
                left, right = b, a
            ln = math.dist(left[:2], right[:2])
            if margin > 0 and ln > 1e-9:
                m = min(margin, ln / 2.0)
                f = m / ln
                left, right = (tuple(left[k] + (right[k] - left[k]) * f for k in range(3)),
                               tuple(right[k] + (left[k] - right[k]) * f for k in range(3)))
            for ax, ay, r in avoid:           # pull a portal end that lies within r of a blocker towards the other end
                left, right = _clear(left, right, ax, ay, r), _clear(right, left, ax, ay, r)
            out.append((left, right))
        return out

    def route(self, src, dst, margin=MARGIN, snap=SNAP_R, avoid=(), door=0.0):
        """Route between two points (x, y[, z]). Raises NoRoute if either is off the mesh or no path joins them.
        door > 0: a run of portals narrower than `door` m (a doorway) is crossed on its axis, through its middle,
        from DOOR_LEAD m before it to DOOR_LEAD m after it, the way a player lines up with a door."""
        if not all(math.isfinite(v) for v in tuple(src) + tuple(dst)):
            raise NoRoute(f'start or goal is not a finite point: {src} {dst}')
        z = lambda p: p[2] if len(p) > 2 else None
        starts = self.locate_all(src[0], src[1], z(src), snap)
        if not starts:
            raise NoRoute(f'start {src[0]:.1f},{src[1]:.1f} is not on the nav mesh')
        goals = self.locate_all(dst[0], dst[1], z(dst), snap)
        if not goals:
            raise NoRoute(f'goal {dst[0]:.1f},{dst[1]:.1f} is not on the nav mesh')
        best = None             # several floors under a point (no height given): the cheapest pair wins
        for s in starts:
            for d in goals:
                found = self.corridor(s[0], s[1], d[0], d[1], avoid)
                if found is not None and (best is None or found[2] < best[0][2]):
                    best = (found, s, d)
        if best is None:
            raise NoRoute('no path over the nav mesh between the two points')
        (corr, segs, _), s, d = best
        pts, jumps, start, lo = [], [], s[1], 0
        for k in range(len(segs) + 1):       # funnel each run of portals between links
            if k == len(segs) or segs[k][0] != 'portal':
                end = d[1] if k == len(segs) else segs[k][1]
                part = self._funnel_doors(start, end, corr[lo:k + 1], segs[lo:k], margin, avoid, door)
                pts += part
                if k < len(segs):
                    if segs[k][0] == 'link':
                        jumps.append(len(pts) - 1)
                    start, lo = segs[k][2], k + 1
        length = sum(math.dist(a[:2], b[:2]) for i, (a, b) in enumerate(zip(pts, pts[1:])) if i not in jumps)   # links are not walked
        return Route(pts, corr, length, jumps, sum(1 for sg in segs if sg[0] == 'bridge'))

    def _funnel_doors(self, start, end, corr, segs, margin, avoid, door):
        """funnel() over one run of portals, with each narrow door (see route) crossed on its axis."""
        ports = self.portals(corr, segs, margin, avoid)
        if door <= 0:
            return funnel(start, end, ports)
        raw = self.portals(corr, segs, 0.0)
        width = lambda p: math.dist(p[0][:2], p[1][:2])
        mid = lambda p: tuple((p[0][k] + p[1][k]) / 2 for k in range(3))
        groups, i = [], 0
        while i < len(raw):
            if width(raw[i]) < door:
                j = i
                while j + 1 < len(raw) and width(raw[j + 1]) < door and math.dist(mid(raw[j + 1])[:2], mid(raw[j])[:2]) < DOOR_LINK:
                    j += 1
                if math.dist(mid(raw[i])[:2], mid(raw[j])[:2]) <= DOOR_SPAN:
                    groups.append((i, j))
                i = j + 1
            else:
                i += 1
        if not groups:
            return funnel(start, end, ports)

        def axis(p):                       # unit travel direction through portal p (left is counter-clockwise)
            vx, vy = p[1][0] - p[0][0], p[1][1] - p[0][1]
            n = math.hypot(vx, vy) or 1.0
            return -vy / n, vx / n

        def lead(p, poly, sign):           # the point DOOR_LEAD (or half) before/after p's middle, if on the mesh
            m, (ax, ay) = mid(p), axis(p)
            for d in (DOOR_LEAD, DOOR_LEAD / 2):
                q = (m[0] + sign * ax * d, m[1] + sign * ay * d, m[2])
                if self._inside(self.polys[poly], q[0], q[1]):
                    return q
            return None

        out, cur, lo = [], start, 0
        for i0, i1 in groups:
            entry = lead(raw[i0], corr[i0], -1)
            exit_ = lead(raw[i1], corr[i1 + 1], +1)
            door_pts = [mid(raw[k]) for k in range(i0, i1 + 1)] + ([exit_] if exit_ else [])
            to = entry or door_pts[0]
            part = funnel(cur, to, ports[lo:i0])
            out += part if not out else part[1:]
            out += door_pts if entry else door_pts[1:]
            cur, lo = out[-1], i1 + 1            # the exit lies in corr[i1 + 1]: portal i1 + 1 is still ahead
        part = funnel(cur, end, ports[lo:])
        out += part[1:]
        return out

    def walk_points(self, route, spacing=3.0):
        """Waypoints (x, y, z, jump) for the walker: the route resampled every `spacing` m (corners kept), z from
        the planes of the corridor's polygons; jump is 1 on the point a link leaves from."""
        out = []
        corners = [tuple(c[:2]) for c in route.points[1:-1]]
        for p in route.dense(spacing, flags=True):
            z = p[2]
            for i in route.polys:
                if self._inside(self.polys[i], p[0], p[1]):
                    pz = self.poly_z(self.polys[i], p[0], p[1])
                    if abs(pz - z) < FLOOR_DZ:
                        z = pz
                        break
            narrow = any(math.dist(p[:2], c) < CORNER_NARROW_M for c in corners)
            out.append((p[0], p[1], z, p[3], int(narrow)))
        return out


def _clear(p, q, ax, ay, r):
    """Portal end p moved towards q until it is r from (ax, ay) in xy, but no further than the portal's middle."""
    if math.dist(p[:2], (ax, ay)) >= r:
        return p
    mid = tuple((p[k] + q[k]) / 2 for k in range(3))
    lo, hi = 0.0, 1.0                          # fraction of the way from p to mid
    if math.dist(mid[:2], (ax, ay)) < r:
        return mid
    for _ in range(20):
        t = (lo + hi) / 2
        c = tuple(p[k] + (mid[k] - p[k]) * t for k in range(3))
        lo, hi = (t, hi) if math.dist(c[:2], (ax, ay)) < r else (lo, t)
    return tuple(p[k] + (mid[k] - p[k]) * hi for k in range(3))


def _read_spots(path):
    """The stuck-spot file: [[x, y, r, seen], ...]; [] when missing or bad."""
    import json
    try:
        with open(path, encoding='utf-8') as f:
            items = json.load(f)
        return [[float(b[0]), float(b[1]), float(b[2]) if len(b) > 2 else BLOCKER_R, int(b[3]) if len(b) > 3 else 1]
                for b in items]
    except (OSError, ValueError, TypeError, IndexError):
        return []


def load_blockers(path, seen=BLOCKER_SEEN):
    """Remembered stuck spots seen at least `seen` times, as [(x, y, r)]. The file is permanent lab memory next
    to the nav mesh cache (one per layer); delete it to forget."""
    return [(b[0], b[1], b[2]) for b in _read_spots(path) if b[3] >= seen]


def add_blockers(path, points, merge=BLOCKER_MERGE):
    """Count stuck spots (x, y) at path: a spot within merge m of a kept one adds a sighting to it. Never raises:
    a file that cannot be written only loses this sighting."""
    import json
    kept = _read_spots(path)
    for x, y in points:
        near = next((b for b in kept if math.dist((x, y), b[:2]) <= merge), None)
        if near:
            near[3] += 1
        else:
            kept.append([round(x, 2), round(y, 2), BLOCKER_R, 1])
    kept = kept[-BLOCKER_MAX:]
    tmp = f'{path}.{os.getpid()}.tmp'
    try:
        with open(tmp, 'w', encoding='utf-8') as f:
            json.dump(kept, f)
        os.replace(tmp, path)
    except OSError:
        try:
            os.remove(tmp)
        except OSError:
            pass
    return kept


def funnel(start, goal, portals):
    """Simple stupid funnel in xy over (left, right) 3D portal ends (left = counter-clockwise of travel).
    Returns the tight polyline start .. goal as 3D points."""
    ports = [(start, start)] + list(portals) + [(goal, goal)]
    same = lambda a, b: abs(a[0] - b[0]) < 1e-9 and abs(a[1] - b[1]) < 1e-9
    pts = [start]
    apex = left = right = start
    ai = li = ri = 0
    i = 1
    guard = 0
    while i < len(ports):
        guard += 1
        if guard > 10 * len(ports) + 100:
            print('navmesh: funnel did not converge; the rest of this stretch is a straight line', file=sys.stderr)
            break
        l, r = ports[i]
        restart = False
        if cross(apex, right, r) >= 0:
            if same(apex, right) or cross(apex, left, r) < 0:
                right, ri = r, i
            else:
                pts.append(left)
                apex, ai = left, li
                left = right = apex
                li = ri = ai
                i = ai + 1
                restart = True
        if not restart and cross(apex, left, l) <= 0:
            if same(apex, left) or cross(apex, right, l) > 0:
                left, li = l, i
            else:
                pts.append(right)
                apex, ai = right, ri
                left = right = apex
                li = ri = ai
                i = ai + 1
                restart = True
        if not restart:
            i += 1
    if not same(pts[-1], goal) or len(pts) == 1:
        pts.append(goal)
    return pts


def walker_spec(pts):
    """The points as bot/walk.py's "x,y,z,jump;..." argument."""
    def one(p):
        x, y, z, j = p[:4]
        n = len(p) > 4 and p[4]
        return f'{x:.2f},{y:.2f},{z:.2f}' + (f',{int(bool(j))},1' if n else (',1' if j else ''))
    return ';'.join(one(p) for p in pts)


def deviations(path, recorded):
    """For each recorded point, its xy distance to the polyline `path`."""
    out = []
    for p in recorded:
        best = 1e18
        for a, b in zip(path, path[1:]) if len(path) > 1 else [(path[0], path[0])]:
            dx, dy = b[0] - a[0], b[1] - a[1]
            ll = dx * dx + dy * dy
            t = 0.0 if ll == 0 else min(1.0, max(0.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / ll))
            best = min(best, math.hypot(p[0] - (a[0] + dx * t), p[1] - (a[1] + dy * t)))
        out.append(best)
    return out


def _built_key(files, *parts):
    """A key for built meshes: the tag files (name, size, mtime), the parts, and this module's and the decoder's code."""
    h = hashlib.sha1()
    for path in sorted(files):
        st = os.stat(path)
        h.update(f'{os.path.basename(path)}:{st.st_size}:{st.st_mtime_ns};'.encode())
    h.update(repr(parts).encode())
    for src in (__file__, _decoder().__file__):
        with open(src, 'rb') as f:
            h.update(f.read())
    return h.hexdigest()[:20]


def _memo(path, build):
    """build(), kept as a pickle at path (a lab cache this tool writes itself); a bad or stale file is rebuilt."""
    if path and os.path.exists(path):
        try:
            with open(path, 'rb') as f:
                return pickle.load(f)
        except Exception:
            pass
    value = build()
    if path:
        tmp = f'{path}.{os.getpid()}.tmp'
        try:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(tmp, 'wb') as f:
                pickle.dump(value, f, protocol=pickle.HIGHEST_PROTOCOL)
            os.replace(tmp, path)
        except Exception:                      # a cache that cannot be written costs only the next build
            try:
                os.remove(tmp)
            except OSError:
                pass
    return value


def load_cache(cache, layer=0, bounds=None, bridge=BRIDGE_GAP, built_dir=None):
    """A NavMesh from the cached tag bodies in `cache`, layer `layer`; bounds (x0, y0, x1, y1) keeps only
    the tiles that overlap it. Tiles without that layer are skipped. Raises NoRoute if nothing loads.
    built_dir: keep the decoded tiles and each built mesh there as pickles, keyed on the tag files, the layer,
    the bridge and this code (building a mesh takes seconds, loading it a few hundredths)."""
    if layer < 0:
        raise NoRoute(f'nav mesh layer {layer} is negative')
    dec = _decoder()
    files = dec.cached_files(cache)
    key = _built_key(files.values(), layer) if built_dir else None
    tiles = [t for t in _memo(built_dir and os.path.join(built_dir, f'tiles-{key}.pickle'),
                              lambda: _decode_tiles(dec, files, layer))
             if not (bounds and (t.bounds[2] < bounds[0] or t.bounds[0] > bounds[2] or
                                 t.bounds[3] < bounds[1] or t.bounds[1] > bounds[3]))]
    if not tiles:
        raise NoRoute(f'no nav tiles for layer {layer} in the cache (run d1-navmesh.py extract)')
    if not built_dir:
        return NavMesh(tiles, bridge)
    mkey = hashlib.sha1(f'{key}|{bridge}|{",".join(t.name for t in tiles)}'.encode()).hexdigest()[:20]
    return _memo(os.path.join(built_dir, f'mesh-{mkey}.pickle'), lambda: NavMesh(tiles, bridge))


def _decode_tiles(dec, files, layer):
    tiles = []
    for tag, path in sorted(files.items()):
        with open(path, 'rb') as f:
            layers = dec.decode_tag(f.read())
        if layer >= len(layers):
            continue
        lay = layers[layer]
        tiles.append(Tile('0x%08x' % tag, lay['verts'], lay['polys'], lay['links']))
    return tiles


def plan_points(cache, here, goal, layer=0, spacing=3.0, mesh=None):
    """(route, walker points as (x, y, z, jump), without the start) from here to goal over the cached mesh."""
    mesh = mesh or load_cache(cache, layer)
    r = mesh.route(here, goal)
    return r, mesh.walk_points(r, spacing)[1:]


def main(argv=None):
    import argparse
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('cache'); ap.add_argument('src'); ap.add_argument('dst')
    ap.add_argument('--layer', type=int, default=0)
    a = ap.parse_args(argv)
    pt = lambda s: tuple(float(v) for v in s.split(','))
    try:
        r, pts = plan_points(a.cache, pt(a.src), pt(a.dst), a.layer)
    except NoRoute as e:
        print(f'no route: {e}')
        return 1
    print(f'length {r.length:.1f} m over {len(r.polys)} polygons')
    print(walker_spec(pts))
    return 0


if __name__ == '__main__':
    sys.exit(main())
