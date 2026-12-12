# SPDX-License-Identifier: GPL-2.0-or-later
# ADDRESS PROVENANCE: every eboot address, offset and code site in this file is for build 56578 (the 01.33 eboot).
# Source: unverified. The PR (Broadcastsage #809) names no Ghidra export or capture; the author reports reading
# them from the client's code in one live lab session. Re-derive before trusting them (see README.md).
"""Match director (crucible-bots): a timed, scored match against the enemy squads on a Crucible map.

    py -3 director.py 135 [--count 3] [--respawn 12] [--time 600] [--score 50] [--rematch 20]

launch.ps1 starts it beside the game when "enemies" and "director" are on in mod.json. It follows the game's
own state in the emulator log and the activity host's log of the current session:

  match start   entering activity:in_world. After a few seconds every enemy squad gets a new generation with
                --count members (served through the activity host's control file, as lab.bat's "s" does).
  during        every second it reads the squads (d1reimagined's squad tracker). A squad short of members for
                --respawn seconds gets a new generation: the survivors stay and the game tops it back up at
                the squad's own spawn point.
  score         from what the game itself reports to the activity host (its log: "incident N reported by the
                client"): `kill` (1825) in a batch with weapon incidents is a kill for you (734+1825 alone = AI killed AI); `player_died` (2079) and `suicide` (643) are a
                point for the enemy team.
  in the game   the score is the match's own scoreboard row (kind 15, 0x808008D0: your kills and deaths,
                team 0 = you, team 1 = the enemy squads), served on every change, and the match runs at
                lifetime 3 (play).
  match end     at --time seconds, or when either side reaches --score: the final scoreboard, then lifetime
                6 (the results screen), after --rematch seconds 7 (post-game) and 10 s later 8 (the end of
                the activity: back to orbit), as a Crucible match ends.
  leaving       leaving the world (orbit, crash) ends the match without a result.

It writes director/state.json (director/overlay.py can show it; off by default) and director/director-log.txt, and appends
one line per match to training/matches-vs-enemies.csv.
"""
import argparse, json, os, re, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
MOD = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(MOD, 'lab'))
sys.path.insert(0, os.path.join(MOD, 'unlock'))
import lab  # noqa: E402  (Game, squad_image, run_folder, sensor_group, mine, SQUAD_A)
sys.path.insert(0, os.path.join(MOD, 'perf'))
import sampler  # noqa: E402  (passive frame timing: perf/frames-log.txt)
from unlock_crucible import running_emulator  # noqa: E402

lab.LOG = os.path.join(HERE, 'director-log.txt')
say = lab.say
STATE_FILE = os.path.join(HERE, 'director-state.json')  # not state.json: an overlay left running from an old session reads that one
RESULTS = os.path.join(MOD, 'training', 'matches-vs-enemies.csv')
STATE = re.compile(r"Entering state '([^']+)'")
INCIDENT = re.compile(r'incident (\d+) reported by the client')
KILL, DIED, SUICIDE = 1825, 2079, 643
SNAP_EVERY = 3  # read the squads every 3 s (each read walks the game's memory; less load on the emulator)


class Batches:
    """Groups the activity host's 'incident N reported' lines into the client's udt-18 batches."""
    def __init__(self):
        self.cur, self.buf = [], ''

    def feed(self, text):
        self.buf += text
        lines = self.buf.split('\n')
        self.buf = lines.pop()
        out = []
        for ln in lines:
            m = INCIDENT.search(ln)
            if m:
                self.cur.append(int(m.group(1)))
            elif 'CAPTURED udt 18' in ln and self.cur:
                out.append(self.cur); self.cur = []
        return out
# The in-game Crucible rows (Rusted Lands' frame group 0xc2dacaf7): the scoreboard (kind 15, sub 1, value type
# 0x808008D0) and the lifetime (`@phase N` in a control list: 3 play, 6 results, 7 post-game, 8 end of activity).
SCOREBOARD_KIND, SCOREBOARD_TYPE = 0xF, 0x808008D0
PLAYER_KEY = bytes.fromhex('d100000000000201')  # the d1reimagined Guardian's player key, as rows carry it


def scoreboard_image(you_kills, you_deaths, enemy_score, player_key=PLAYER_KEY):
    """The whole 0x808008D0 image (19,792 bytes; d1reimagined scoreboard_rows.rs offsets): one player row
    (kills in stat 0, deaths in stat 22 of the 23 Crucible stats) and two team rows (team 0 = you, team 1 =
    the enemy squads), each with its score in stat 0."""
    import struct as st
    b = bytearray(0x4D50)
    st.pack_into('<i', b, 0x0, 1)                       # player count
    row = 0x10
    b[row:row + 8] = player_key                          # player identity (kind 0x123)
    st.pack_into('<i', b, row + 0xC, 23)                 # stat count
    st.pack_into('<f', b, row + 0x10 + 4 * 0, float(you_kills))
    st.pack_into('<f', b, row + 0x10 + 4 * 22, float(you_deaths))
    st.pack_into('<i', b, 0x4A10, 2)                     # team count
    for i, (team, score) in enumerate(((0, you_kills), (1, enemy_score))):
        t = 0x4A14 + 56 * i
        b[t] = team
        st.pack_into('<i', b, t + 4, 1)
        st.pack_into('<f', b, t + 8, float(score))
    st.pack_into('<I', b, 0x4D3C, 0x811C9DC5)            # category: FNV-1 of nothing
    return bytes(b)


class Tail:
    """Follows a growing text file from its current end."""
    def __init__(self, path):
        self.path = path
        try:
            self.pos = os.path.getsize(path)
        except OSError:
            self.pos = 0

    def new_text(self):
        try:
            size = os.path.getsize(self.path)
        except OSError:
            return ''
        if size < self.pos:
            self.pos = 0
        with open(self.path, 'rb') as f:
            f.seek(self.pos)
            chunk = f.read()
            self.pos = f.tell()
        return chunk.decode('utf-8', 'replace')


class GameState:
    def __init__(self, emu):
        self.tail = Tail(os.path.join(emu, 'user', 'log', 'shad_log.txt'))
        self.tail.pos = max(0, self.tail.pos - 8_000_000)
        self.state = None
        self.read()

    def read(self):
        for m in STATE.finditer(self.tail.new_text()):
            self.state = m.group(1)
        return self.state


def ah_log():
    run, _ = lab.run_folder()
    return os.path.join(run, 'boot', 'activity-host.log')


def write_state(**kw):
    kw['updated'] = time.time()
    tmp = STATE_FILE + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(kw, f)
    os.replace(tmp, STATE_FILE)


def send(game, frame_group, squads, note, phase=None, board=None):
    """Serve the live client list with every squad's current (generation, count)."""
    local, cl = game.clients()
    run, control = lab.run_folder()
    lines = [f'# crucible-bots director: {note}']
    if phase is not None:
        lines.append(f'@phase {phase}')
    for c in cl:
        line = f'{c["h"]:#010x} {c["kind"]:#x} {c["sub"]} {int(c["A"] != 0xFFFFFFFF)} {int(c["B"] != 0xFFFFFFFF)}'
        key = (c['h'], c['sub'])
        if c['kind'] == 1 and c['A'] == lab.SQUAD_A and key in squads:
            gen, count = squads[key]
            line += f' 0x8080071E {lab.squad_image(gen, count)}'
        elif board is not None and c['h'] == frame_group and c['kind'] == SCOREBOARD_KIND:
            line = f'{c["h"]:#010x} {c["kind"]:#x} {c["sub"]} 1 0 {SCOREBOARD_TYPE:#010x} {board.hex()}'
        lines.append(line)
    lst = os.path.join(run, 'crucible-bots-director.txt')
    open(lst, 'w', encoding='utf-8', newline='\n').write('\n'.join(lines) + '\n')
    with open(control, 'a', encoding='utf-8') as f:
        f.write(f'clients {frame_group:#x} {lst}\n')


def probe_entities(game):
    """One-time read (no writes): which entity definition the player's Guardian and an enemy are built from,
    and their component tags. For the Guardian-bot build: director/probe.json."""
    import importlib, struct as _s
    sys.path.insert(0, os.path.dirname(game.g['__file__']))
    ut = importlib.import_module('d1_unit_tracking')
    p, base, tr = game.p, game.base, game.tracker
    def entity_of(transform):
        t = base + 0x2692220
        data, stride = p.u(t + 8, 'Q'), p.u(t + 16, 'I')
        ent = data + (transform & 0x1FFF) * stride
        parent = p.u(ent + 0x54, 'I')
        root = tr.resolve(parent)
        definition = p.u(root + 8, 'I')
        comps = []
        try:
            for off in tr.component_offsets(root):
                comps.append(f'{p.u(root + off, "I"):#010x}@{off:#x}')
        except Exception as exc:  # noqa: BLE001
            comps.append(f'error {exc}')
        return {'transform': f'{transform:#x}', 'parent': f'{parent:#x}', 'definition': f'{definition:#010x}',
                'root_head': p.read(root, 0x40).hex(), 'components': comps}
    out = {'time': time.strftime('%Y-%m-%d %H:%M:%S')}
    try:
        u = ut.read_unit_position(p, base, 0)
        if u:
            out['player'] = entity_of(p.u(u.address + 0x2C, 'I'))
            out['player']['unit'] = f'{u.address:#x}'
    except Exception as exc:  # noqa: BLE001
        out['player_error'] = str(exc)
    try:
        snap = game.snapshot()
        out['enemies'] = []
        for r in snap.get('squads', []):
            for m in r.get('members', []):
                if m.get('transform_handle') and len(out['enemies']) < 4:
                    e = entity_of(m['transform_handle'])
                    e['squad'] = f"{r['group']:#x}:{r['index']}"
                    out['enemies'].append(e)
    except Exception as exc:  # noqa: BLE001
        out['enemy_error'] = str(exc)
    with open(os.path.join(HERE, 'probe.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, indent=1)
    say(f"probe: player entity {out.get('player', {}).get('definition')}, "
        f"{len(out.get('enemies', []))} enemy entities -> director/probe.json")


GUARD_AT = 0x2F6AF00  # client patch GUARD_PATCH (content/prepare.py) counts its hits here | 56578, unverified
_guard_last = [None]


def guard_report(game):
    """Log new hits of the AI event release guard (dead event / dead record handles it skipped): the handles and
    the eboot offset of the code that released the event, which tells which holder had the bad handle."""
    try:
        p, base = game.p, game.base
        raw = p.read(base + GUARD_AT, 0x28)
    except Exception:  # noqa: BLE001
        return
    import struct as _s
    ev_n, ev_h, rec_n, rec_h, ev_ret, rec_ret, rec_ev = _s.unpack_from('<IIIIQQI', raw)
    cur = (ev_n, rec_n)
    if cur == _guard_last[0]:
        return
    _guard_last[0] = cur
    if not ev_n and not rec_n:
        return
    off = lambda a: f'eboot+{a - base:#x}' if base <= a < base + 0x3000000 else f'{a:#x}'
    line = (f'guard: {ev_n} dead events skipped (last {ev_h:#010x}, released from {off(ev_ret)}); '
            f'{rec_n} dead records cut (last {rec_h:#010x} in event {rec_ev:#010x}, released from {off(rec_ret)})')
    say(line)
    with open(os.path.join(HERE, 'guard-hits.txt'), 'a', encoding='utf-8') as f:
        f.write(time.strftime('%H:%M:%S ') + line + '\n')


def record(map_name, result, you, enemy, seconds):
    new = not os.path.exists(RESULTS)
    os.makedirs(os.path.dirname(RESULTS), exist_ok=True)
    with open(RESULTS, 'a', encoding='utf-8') as f:
        if new:
            f.write('ended,map,result,your_kills,enemy_score,seconds\n')
        f.write(f'{time.strftime("%Y-%m-%d %H:%M:%S")},{map_name},{result},{you},{enemy},{seconds:.0f}\n')


def check_guardian_tags(game):
    """Which tags the Guardian-bodied enemy definition (and the Guardian components it borrows) needs are NOT
    loaded on this map: director/guardian-residency.txt. Read-only."""
    path = os.path.join(HERE, 'guardian-tags.txt')
    if not os.path.exists(path):
        return
    tags = [int(l, 16) for l in open(path) if l.startswith('0x')]
    missing, errs = [], []
    for t in tags:
        try:
            if not lab.resident(game, t):
                missing.append(t)
        except Exception:  # noqa: BLE001
            errs.append(t)
    with open(os.path.join(HERE, 'guardian-residency.txt'), 'w', encoding='utf-8') as f:
        f.write(f'# {time.strftime("%H:%M:%S")} {len(tags)} tags, {len(missing)} not loaded, {len(errs)} unreadable\n')
        for t in missing:
            f.write(f'missing {t:#010x}\n')
        for t in errs:
            f.write(f'error {t:#010x}\n')
    say(f'guardian tags: {len(tags)} checked, {len(missing)} not loaded, {len(errs)} unreadable -> guardian-residency.txt')


def play(game, gs, a, frame_group, map_name):
    """One map visit: matches back to back until the player leaves the world."""
    sampler.start(game, f'{map_name}: waiting for spawn')
    local, cl = game.clients()
    keys = [(c['h'], c['sub']) for c in cl if c['kind'] == 1 and c['A'] == lab.SQUAD_A and lab.mine(c, local)]
    if not keys:
        say('no enemy squads in this map (is the enemy content on?); waiting until you leave')
        write_state(phase='none', map=map_name)
        while gs.read() == 'activity:in_world':
            time.sleep(5)
        return
    # Wait for your Guardian to spawn in this world before any squad: the activity host logs the client's
    # player_spawned_initial (2014) / player_spawned (566). Enemies built on the Guardian body need the
    # player's own body resident (the v17 run crashed as bots spawned in a world where you had not).
    t_wait = time.time()
    while gs.read() == 'activity:in_world':
        try:
            txt = open(ah_log(), encoding='utf-8', errors='replace').read()
        except OSError:
            txt = ''
        cut = txt.rfind('stamped: tick 0\n')
        if re.search(r'incident (2014|566) reported', txt[cut if cut >= 0 else 0:]):
            say(f'you spawned ({time.time() - t_wait:.0f} s); starting the match in 5 s')
            try:
                check_guardian_tags(game)
            except Exception as exc:  # noqa: BLE001
                say(f'guardian tag check failed: {exc}')
            time.sleep(5)
            break
        if time.time() - t_wait > 180:
            say('no player spawn seen in 180 s; starting anyway')
            break
        time.sleep(1)
    incidents = Tail(ah_log())
    batches = Batches()
    gen = int(time.time()) % 100000 * 10
    match_no = 0
    while gs.read() == 'activity:in_world':
        match_no += 1
        squads = {k: (gen, a.count) for k in keys}
        gen += 1
        board = scoreboard_image(0, 0, 0)
        send(game, frame_group, squads, f'match {match_no} start', phase=3, board=board)
        t0 = time.time()
        you = enemy = 0
        last_sent = (0, 0)
        feed = []
        say(f'match {match_no} start: {len(keys)} squads x {a.count}, {a.time:g} s, first to {a.score}')
        sampler.label(f'{map_name}: match {match_no}')
        seen_alive, short_since = set(), {}
        result = None
        probed = False
        while gs.read() == 'activity:in_world':
            for batch in batches.feed(incidents.new_text()):
                # The client reports one udt-18 batch per event. Your kills carry weapon/medal incidents too
                # (2389 and others); a batch of only 734+1825 is an AI-vs-AI kill (seen in every run), so it
                # does not score.
                if KILL in batch and set(batch) - {734, KILL}:
                    you += 1
                    feed.append([time.time(), 'You got a kill'])
                elif DIED in batch or SUICIDE in batch:
                    enemy += 1
                    feed.append([time.time(), 'You died' if DIED in batch else 'Suicide'])
            left = a.time - (time.time() - t0)
            if you >= a.score or enemy >= a.score or left <= 0:
                result = 'VICTORY' if you > enemy else 'DEFEAT' if enemy > you else 'DRAW'
                break
            guard_report(game)
            snap = game.snapshot() if int(time.time()) % SNAP_EVERY == 0 else {'unavailable': 'skipped'}
            alive_total = 0
            if 'unavailable' not in snap:
                alive = {(r['group'], r['index']): r['member_count'] for r in snap['squads']}
                alive_total = sum(alive.values())
                now = time.time()
                bump = []
                for k in keys:
                    n = alive.get(k, 0)
                    if n:
                        seen_alive.add(k)
                    if n >= squads[k][1]:
                        short_since.pop(k, None)
                    elif k in seen_alive and now - short_since.setdefault(k, now) >= a.respawn:
                        bump.append(k)
                if bump:
                    for k in bump:
                        g, c = squads[k]
                        squads[k] = (g + 1, c)
                        short_since.pop(k, None)
                    send(game, frame_group, squads, f'match {match_no} respawn {len(bump)}',
                         board=scoreboard_image(you, enemy, enemy))
                    last_sent = (you, enemy)
                    say(f'respawn: {" ".join(f"{h:#x}:{s}" for h, s in bump)} ({alive_total} alive)')
            if not probed and alive_total and time.time() - t0 > 20:
                probed = True
                try:
                    probe_entities(game)
                except Exception as exc:  # noqa: BLE001
                    say(f'probe failed: {exc}')
            if (you, enemy) != last_sent:
                send(game, frame_group, squads, f'match {match_no} score {you}-{enemy}', board=scoreboard_image(you, enemy, enemy))
                last_sent = (you, enemy)
            feed = [f for f in feed if time.time() - f[0] < 6]
            write_state(phase='playing', map=map_name, match=match_no, you=you, enemy=enemy,
                        score_limit=a.score, time_left=max(0, left), enemies_alive=alive_total,
                        feed=[f[1] for f in feed[-4:]])
            time.sleep(1)
        if result is None:
            say(f'match {match_no} left unfinished ({gs.state}): you {you}, enemy {enemy}')
            write_state(phase='none', map=map_name)
            return
        played = time.time() - t0
        say(f'match {match_no} over: {result}, you {you}, enemy {enemy}, {played:.0f} s')
        record(map_name, result, you, enemy, played)
        # As a Crucible match ends: the final scoreboard, then the results (lifetime 6), the post-game (7)
        # and the end of the activity (8), which takes the game back to orbit.
        final = scoreboard_image(you, enemy, enemy)
        send(game, frame_group, squads, f'match {match_no} final board', board=final)
        time.sleep(1)
        send(game, frame_group, squads, f'match {match_no} results',
             phase=6, board=final)
        write_state(phase='over', map=map_name, match=match_no, result=result, you=you, enemy=enemy, score_limit=a.score)
        t_end = time.time()
        stage = 6
        while gs.read() == 'activity:in_world':
            el = time.time() - t_end
            if stage == 6 and el >= a.rematch:
                stage = 7
                send(game, frame_group, squads, f'match {match_no} post-game', phase=7, board=final)
            elif stage == 7 and el >= a.rematch + 10:
                stage = 8
                send(game, frame_group, squads, f'match {match_no} end of activity', phase=8, board=final)
            incidents.new_text()
            time.sleep(1)
        say(f'match {match_no}: left the world ({gs.state})')
        write_state(phase='none', map=map_name)
        return


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('map', nargs='?', default='135')
    ap.add_argument('--count', type=int, default=3, help='members per squad')
    ap.add_argument('--respawn', type=float, default=12.0, help='seconds from a death to the top-up')
    ap.add_argument('--time', type=float, default=600.0, help='match length in seconds')
    ap.add_argument('--score', type=int, default=50, help='score limit (kills, or your deaths for the enemy)')
    ap.add_argument('--rematch', type=float, default=20.0, help='seconds on the results screen')
    a = ap.parse_args()
    frame_group, name, world = lab.sensor_group(a.map)
    open(lab.LOG, 'w').close()
    say(f'match director: {name} ({a.map}); {a.count} per squad, respawn {a.respawn:g} s, '
        f'{a.time:g} s matches, first to {a.score}')
    write_state(phase='waiting', map=name)
    emu = None
    while not emu:
        emu = running_emulator()
        if not emu:
            time.sleep(5)
    gs = GameState(emu)
    while running_emulator():
        if gs.read() != 'activity:in_world':
            write_state(phase='waiting', map=name)
            time.sleep(3)
            continue
        time.sleep(6)  # let the world settle
        try:
            play(lab.Game(), gs, a, frame_group, name)
        except (OSError, SystemExit) as exc:
            say(f'director: {exc}; retrying')
            time.sleep(5)
    write_state(phase='closed', map=name)
    say('the game closed; director done')


if __name__ == '__main__':
    main()
