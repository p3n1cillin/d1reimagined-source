# SPDX-License-Identifier: GPL-2.0-or-later
# ADDRESS PROVENANCE: every eboot address, offset and code site in this file is for build 56578 (the 01.33 eboot).
# Source: unverified. The PR (Broadcastsage #809) names no Ghidra export or capture; the author reports reading
# them from the client's code in one live lab session. Re-derive before trusting them (see README.md).
"""Enemy lab (crucible-bots): boot into a map ONCE, then try squad spawns in seconds.

    py -3 lab.py           Rusted Lands (135)
    py -3 lab.py 168       The Dark Within (Cosmodrome, Dome A: the Hive squads we copy)

Gets the game into the map like quick-test does, then waits for a command:

    s            spawn: every squad this machine runs gets a NEW generation (count 1), then watch 15 s
    s 3          spawn with 3 members per squad
    s 3 0x41d61611   only that squad group
    w            watch the squads again for 10 s
    p            list the squad sensor rows (revision, owner, pending)
    q            quit (the game keeps running)

"watch" reads the game's own squad components (d1reimagined's squad tracker, read-only):
for every squad it prints how many members exist and where the first one stands. Everything is
also written to lab/lab-log.txt so you can paste one file.
"""
import json, os, struct, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
MOD = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(MOD, 'unlock'))
from unlock_crucible import running_emulator, load_winguest  # noqa: E402

MAP = next((a for a in sys.argv[1:] if a.isdigit()), '135')
LOG = os.path.join(HERE, 'lab-log.txt')
SQUAD_A, SQUAD_B = 0x8080071E, 0x80800357
ABSENT = (0x811C9DC5, 0xFF, 0xFFFF)


def say(m=''):
    line = time.strftime('%H:%M:%S ') + m if m else ''
    print(line, flush=True)
    with open(LOG, 'a', encoding='utf-8') as f:
        f.write(line + '\n')


def squad_image(gen, count):
    """d1reimagined's d1-squad-states.py layout (56578, 124 bytes): desired count, new generation."""
    b = bytearray(124)
    for ref in (0x00, 0x08, 0x50, 0x58):
        struct.pack_into('<IBxH', b, ref, *ABSENT)
    for off in (0x48, 0x4C, 0x78):
        struct.pack_into('<I', b, off, 0x811C9DC5)
    if count:
        struct.pack_into('<I', b, 0x2C, 1)
        struct.pack_into('<h', b, 0x30, count)
    struct.pack_into('<I', b, 0x44, gen)
    b[0x74] = 0xFF
    return bytes(b).hex()


def sensor_group(index):
    path = os.path.join(MOD, 'content', 'generated', 'worlds', 'activities.tsv')
    if not os.path.exists(path):
        path = os.path.normpath(os.path.join(MOD, '..', '..', 'ps4', 'fixtures', '56578', 'worlds', 'activities.tsv'))
    if not os.path.exists(path):
        cfg = json.load(open(os.path.join(MOD, 'mod.json'), encoding='utf-8'))
        app = os.path.normpath(os.path.join(MOD, cfg.get('d1reimagined_app', '../../d1reimagined/app')))
        path = os.path.join(app, 'ps4', 'fixtures', '56578', 'worlds', 'activities.tsv')
    head = None
    for line in open(path, encoding='utf-8'):
        if line.startswith('#'):
            continue
        r = line.rstrip('\n').split('\t')
        if head is None:
            head = {k: i for i, k in enumerate(r)}
            continue
        if r[0] == str(index):
            return int(r[head['sensor_group']], 16), r[head['name']], r[head['world']]
    sys.exit(f'activity {index} is not in {path}')


def run_folder():
    import glob
    # D1_RUN_STAGING names the folder that holds the run folders (<staging>/*/*/server.env); default: the repo's.
    staging = os.environ.get('D1_RUN_STAGING') or os.path.normpath(os.path.join(MOD, '..', '..', 'ps4', 'cfw-staging'))
    cands = glob.glob(os.path.join(staging, '*', '*', 'server.env'))
    if not cands:
        sys.exit('No run folder found.')
    env = max(cands, key=os.path.getmtime)
    for line in open(env, encoding='utf-8', errors='replace'):
        if line.startswith('D1_AH_CONTROL_FILE='):
            return os.path.dirname(env), line.split('=', 1)[1].strip()
    sys.exit(f'{env} has no D1_AH_CONTROL_FILE')


class Game:
    def __init__(self):
        emu = running_emulator()
        if not emu:
            sys.exit('The game is not running.')
        os.environ['D1_SHADPS4'] = emu
        self.g = load_winguest()
        sys.path.insert(0, os.path.dirname(self.g['__file__']))
        from d1_squad_tracking import SquadReader, Unavailable  # d1reimagined's reader
        # crucible-bots: Guardian-bodied enemies carry the player's body/torso parts (same component types,
        # 0x80803090 / 0x80802B15, so the same layout), which d1reimagined's reader does not list.
        import d1_squad_tracking as _st
        _st.BODY_TAGS.add(0x80A7F1D9)
        _st.TORSO_TAGS.add(0x80AD27B4)
        self.Unavailable = Unavailable
        self.p, self.base = self.g['open_client']()
        self.tracker = SquadReader(self.p, self.base)

    def clients(self):
        """Every sensor client of world 0 (the pool walk of probe.py), with owner/pending/revision."""
        p, base, g = self.p, self.base, self.g
        w = p.u(base + g['WORLD_POOL'], 'Q')
        raw = p.u(p.u(base + 0x2693B60 + 8, 'Q') + 0x2114, 'I')
        local = -1 if raw == 0xFFFFFFFF else (raw >> 3) & 0x3F
        P = p.u(w + 0x28, 'Q'); cnt = p.u(P + 0x14, 'i')
        bm = p.u(p.u(p.u(P, 'Q') + 8, 'Q') + 0x10, 'Q')
        data, base_off, esz, mask, flags = p.u(P + 8, 'Q'), p.u(P + 0x1C, 'I'), p.u(P + 0x20, 'I'), p.u(P + 0x24, 'I'), p.u(P + 0x34, 'I')
        reg = p.u(p.u(base + g['REGISTRY'], 'Q'), 'Q')
        out = []
        for slot in range(min(cnt, 8192)):
            if not (p.u(bm + 4 * (slot // 32), 'I') >> (slot % 32)) & 1:
                continue
            hi = p.u(data + base_off + esz * slot, 'I') & mask
            if flags & 0x40000000:
                tag = 0x80000000 | ((hi & 7) << 27) | ((flags << 13) & 0x7FFE000) | (slot & 0x1FFF)
            else:
                tag = ((hi << 23) & 0x7F800000) | ((flags << 13) & 0x7FE000) | (slot & 0x1FFF)
            esi = struct.unpack('<i', struct.pack('<I', tag))[0] >> 13
            sl = (((esi & 0xFFFFFFFF) >> 0x12) | 0x3FF) & esi & 0xFFFFFFFF
            rec = reg + sl * 0x40
            d, es, mk = p.u(rec + 0x10, 'Q'), p.u(rec + 0x30, 'i'), p.u(rec + 0x34, 'i') & 0xFFFFFFFFFFFFFFFF
            e = d + (tag & 0x1FFF) * es
            obj = e - (mk & p.u(e + 8, 'Q'))
            try:
                h, i8, sub, tb, ta, rev = struct.unpack('<IBxhIII', p.read(obj, 0x14))
                pend, own = p.read(obj + 0x15, 1)[0], p.u(obj + 0x60, 'I')
            except OSError:
                continue
            out.append(dict(h=h, kind=i8, sub=sub, A=ta, B=tb, rev=rev, owner=own, pending=pend))
        return local, out

    def snapshot(self):
        try:
            return self.tracker.snapshot()
        except (OSError, self.Unavailable) as exc:
            return {'unavailable': str(exc)}


PKGS = {0xEC: 'race_set_all', 0xEE: 'race_set_all', 0xEF: 'race_set_all', 0xF0: 'race_set_all',
        0x25C: 'cosmo activities', 0x262: 'cosmo activities', 0x265: 'cosmo ambient', 0x268: 'cosmo ambient',
        0x26D: 'cosmo destination', 0x333: 'rusted lands activities', 0x341: 'rusted lands destination'}


def entry_count(pid):
    import glob
    best = 0
    for f in glob.glob(os.path.join(os.path.dirname(os.path.dirname(MOD)), 'game', 'CUSA00219', 'packages', f'*_{pid:04x}_*.pkg')):
        with open(f, 'rb') as fh:
            h = fh.read(0xb8)
        best = max(best, struct.unpack_from('<I', h, 0xb4)[0])
    return best


def resident(game, tag):
    """The tag's object through the client's own resolver (eboot table 0x1A238A0); None when not loaded."""
    p, base, g = game.p, game.base, game.g
    reg = p.u(p.u(base + g['REGISTRY'], 'Q'), 'Q')
    esi = struct.unpack('<i', struct.pack('<I', tag))[0] >> 13
    sl = (((esi & 0xFFFFFFFF) >> 0x12) | 0x3FF) & esi & 0xFFFFFFFF
    rec = reg + sl * 0x40
    d, es, mk = p.u(rec + 0x10, 'Q'), p.u(rec + 0x30, 'i'), p.u(rec + 0x34, 'i') & 0xFFFFFFFFFFFFFFFF
    if not d or es <= 0:
        return None
    e = d + (tag & 0x1FFF) * es
    obj = e - (mk & p.u(e + 8, 'Q'))
    return obj or None


def residency(game):
    """How many entries of each package are loaded right now, and how many Hive race tags."""
    for pid, name in PKGS.items():
        n = entry_count(pid)
        hit = 0
        for i in range(n):
            try:
                if resident(game, 0x80800000 | (pid << 13) | i):
                    hit += 1
            except OSError:
                pass
        say(f'  package {pid:#05x} {name:<26} {hit:5d} of {n:5d} entries loaded')
    path = os.path.join(HERE, 'hive-race-tags.txt')
    tags = [int(l, 16) for l in open(path) if l.startswith('0x')]
    def safe(t):
        try:
            return resident(game, t)
        except OSError:
            return None
    ok = [t for t in tags if safe(t)]
    say(f'  Hive templates need {len(tags)} race_set_all tags: {len(ok)} loaded'
        f' (0x809de53a {"loaded" if safe(0x809de53a) else "NOT loaded"})')


def mine(c, local):
    return c['owner'] == local or c['owner'] > 0x7F


def show_rows(game):
    local, cl = game.clients()
    sq = [c for c in cl if c['kind'] == 1 and c['A'] == SQUAD_A]
    say(f'local id {local}; {len(cl)} sensor clients, {len(sq)} squad rows '
        f'({sum(mine(c, local) for c in sq)} this machine must run)')
    for c in sq:
        say(f'  squad {c["h"]:#010x}:{c["sub"]:<3} rev {c["rev"]:<4} owner {c["owner"]:#x} pending {c["pending"]}'
            + ('' if mine(c, local) else '   (another bubble; skipped)'))


def watch(game, secs):
    last = None
    t0 = time.time()
    while time.time() - t0 < secs:
        s = game.snapshot()
        if 'unavailable' in s:
            line = f'squad reader: {s["unavailable"]}'
        else:
            parts = []
            for r in s['squads']:
                pos = ''
                for m in r['members']:
                    for part in m.get('parts', []):
                        pos = ' @ ' + ','.join(f'{v:.0f}' for v in part['position'])
                        break
                    if pos:
                        break
                parts.append(f'{r["group"]:#x}:{r["index"]}={r["member_count"]}{pos}'
                             + (f' ({len(r["errors"])} err)' if r['errors'] else ''))
            alive = sum(r['member_count'] for r in s['squads'])
            reasons = {}
            for r in s['squads']:
                for e in r['errors']:
                    reasons[e['reason']] = reasons.get(e['reason'], 0) + 1
            if reasons:
                parts.append('| member errors: ' + '; '.join(f'{k} x{v}' for k, v in reasons.items()))
            line = f'{len(s["squads"])} squads, {alive} members, {len(s["targets"])} with bodies | ' + ' '.join(parts)
        if line != last:
            say(line)
            last = line
        time.sleep(1)


def spawn(game, gen, count, group_filter, frame_group):
    local, cl = game.clients()
    run, control = run_folder()
    lines = [f'# crucible-bots lab: live client list, squads gen {gen} count {count}']
    picked = []
    for c in cl:
        a = int(c['A'] != 0xFFFFFFFF)
        b = int(c['B'] != 0xFFFFFFFF)
        line = f'{c["h"]:#010x} {c["kind"]:#x} {c["sub"]} {a} {b}'
        if (c['kind'] == 1 and c['A'] == SQUAD_A and mine(c, local)
                and (group_filter is None or c['h'] == group_filter)):
            line += f' 0x8080071E {squad_image(gen, count)}'
            picked.append(f'{c["h"]:#x}:{c["sub"]}')
        lines.append(line)
    if not picked:
        say('no squad rows this machine runs here (try p)')
        return
    lst = os.path.join(run, 'crucible-bots-lab.txt')
    open(lst, 'w', encoding='utf-8', newline='\n').write('\n'.join(lines) + '\n')
    with open(control, 'a', encoding='utf-8') as f:
        f.write(f'clients {frame_group:#x} {lst}\n')
    say(f'spawn gen {gen}, {count} each -> {len(picked)} squads: {" ".join(picked)}')


def main():
    group, name, world = sensor_group(MAP)
    open(LOG, 'w').close()
    say(f'enemy lab: {name} ({MAP}, world {world}, frame group {group:#x})')
    r = subprocess.run([sys.executable, os.path.join(MOD, 'quick', 'quick_test.py'), MAP, '--no-spawn'])
    if r.returncode:
        sys.exit('Could not get into the map.')
    time.sleep(5)
    game = Game()
    show_rows(game)
    watch(game, 3)
    gen = int(time.time()) % 100000 + 10
    print('commands: s [count] [group] = spawn and watch | w = watch | p = squad rows | r = what is loaded | q = quit')
    while True:
        try:
            cmd = input('lab> ').split()
        except EOFError:
            break
        if not cmd:
            continue
        say('> ' + ' '.join(cmd))
        try:
            if cmd[0] == 'q':
                break
            if cmd[0] == 's':
                count = int(cmd[1]) if len(cmd) > 1 else 1
                gf = int(cmd[2], 16) if len(cmd) > 2 else None
                gen += 1
                spawn(game, gen, count, gf, group)
                watch(game, 15)
            elif cmd[0] == 'w':
                watch(game, 10)
            elif cmd[0] == 'r':
                residency(game)
            elif cmd[0] == 'p':
                show_rows(game)
            else:
                print('s [count] [group] | w | p | r | q')
        except OSError as exc:
            say(f'read failed ({exc}); is the game still in the map? reconnecting')
            try:
                game = Game()
            except SystemExit as e:
                say(str(e))
                break
    say(f'log: {LOG}')


if __name__ == '__main__':
    main()
