#!/usr/bin/env python3
# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
"""Baseline BullShcript scripts for activities that have no restored script.

Reads a world's content export (tools/script-host/tools/export-bundles.mjs: {world, bundles, slices})
and writes a folder of BullShcript files the script host can load for that activity: a root, one
phase per phase row, and one encounter per bundle that holds squads. Only identifiers present in
the rows are used. The result is a rough BASE, not Bungie's script: the flow is inferred from the
rows' order and names and is meant to be replaced by hand-authored scripts one at a time.

  d1-script-base.py --exports DIR --out DIR [--restored DIR] [--world NAME ...] [--list]

Ordering rule (also in ps4/scripts/56578/generated/README.md):
  * phases run in the order of the export's phase rows (type 60, bundle order then row order); if
    every phase name carries a distinct number (`phase00`, `objective02`) they run in that number's
    order instead;
  * inside a phase the objectives run in row order, each begun, waited for and ended in turn;
  * a phase's own squads (rows named `<phase>.sq_*`) are placed in at most 6 waves, one wave per
    objective, the rest after the last objective;
  * a bundle with squads but no phase prefix is an autonomous encounter: its squads are placed in
    at most 6 waves, wave i behind the bundle's i-th player trigger (row order) when it has one;
  * the last phase ends with set_activity_complete().

Game material: the export holds the game's own row names, so the generated output is local data
until the project decides otherwise; nothing here embeds a name.
"""

import argparse
import json
import os
import re
import sys

VERSION = "1"
GEN_ID = "d1-script-base.py v" + VERSION

# Row type ids of build 56578's content exports (read from the 56578 activity-bundle exports, as the
# worked inventories in the notes list them; other builds number them differently).
T_SQUAD, T_OBJECTIVE, T_SEQUENCE, T_PLAYER_MONITOR, T_PLAYER_TRIGGER = 1, 3, 5, 28, 29
T_PLAYER_OBJECTIVE, T_LOCATION, T_PHASE = 32, 55, 60
MAX_WAVES = 6
IDENT = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
ARRAY = re.compile(r"^([A-Za-z_][A-Za-z0-9_]*)\[(\d+)\]$")
# Words a member cannot be named (the language's own and the engine's type names a row might share).
RESERVED = set(
    """and as assert bool break case class continue def default del elif else enum except false finally for from
    global if import in int is lambda nil none not or pass print raise real return script short static string
    switch table true try vector2d vector3d vector4 while with yield location squad object sequence objective
    nav_point player_trigger player_monitor trigger_volume lifetime timer cinematic""".split()
)


def fnv1(text):
    h = 0x811C9DC5
    for c in text.encode():
        h = (h * 0x01000193) & 0xFFFFFFFF
        h ^= c
    return h


def ok_name(name):
    return bool(IDENT.match(name)) and name not in RESERVED


def header(world, what, extra=""):
    return (
        f"# {what}\n"
        "#\n"
        "# GENERATED BASE, not Bungie's script: a rough baseline written by\n"
        f"# {GEN_ID} from the content export of the world \"{world}\".\n"
        "# The flow is inferred from row order and row names; a hand-authored script\n"
        "# replaces it. SPDX-License-Identifier: GPL-2.0-or-later\n"
        + (f"#\n# {extra}\n" if extra else "")
        + "\n"
    )


# --- reading a world ----------------------------------------------------------------------------


class World:
    def __init__(self, data):
        self.name = data["world"] if isinstance(data.get("world"), str) else None
        self.bundles = data["bundles"]
        self.slices = data.get("slices", [])
        self.region_names = {}
        rows = [(b["bundle"], r) for b in self.bundles for r in b["rows"]]
        self.rows = rows
        self.phases = [r["name"] for _, r in rows if r["typeId"] == T_PHASE]
        self.phase_bundles = {b["bundle"] for b in self.bundles if any(r["typeId"] == T_PHASE for r in b["rows"])}
        # The root runs in the bundle that holds the phase rows (the world's own name for most, not all).
        counts = {b["bundle"]: sum(r["typeId"] == T_PHASE for r in b["rows"]) for b in self.bundles}
        self.root_bundle = max(self.phase_bundles, key=lambda h: counts[h]) if self.phase_bundles else None

    def region_hashes(self):
        return {s["region_hash"] for s in self.slices}


def numeric_key(name):
    nums = re.findall(r"\d+", name)
    return int(nums[-1]) if nums else None


def order_phases(names):
    keys = [numeric_key(n) for n in names]
    if len(names) > 1 and all(k is not None for k in keys) and len(set(keys)) == len(keys):
        return [n for _, n in sorted(zip(keys, names))]
    return list(names)


def phase_rows(world, phase):
    """The rows named `<phase>.<rest>`: {rest: row}, in row order."""
    prefix = phase + "."
    out = {}
    for _, r in world.rows:
        if r["name"].startswith(prefix):
            out[r["name"][len(prefix):]] = r
    return out


def squad_decls(rows):
    """rows: [(name, typeId)] of flat squad rows -> ([(decl, [refs])], skipped).
    A decl is ("squad", name) or ("array", name, n); refs are the script expressions to place."""
    singles, arrays, skipped = [], {}, 0
    for name, tid in rows:
        if tid != T_SQUAD:
            continue
        m = ARRAY.match(name)
        if m and ok_name(m.group(1)):
            arrays.setdefault(m.group(1), set()).add(int(m.group(2)))
        elif ok_name(name):
            singles.append(name)
        else:
            skipped += 1
    decls, refs = [], []
    seen = set()
    for name, tid in rows:
        if tid != T_SQUAD:
            continue
        m = ARRAY.match(name)
        if m and ok_name(m.group(1)):
            base = m.group(1)
            if base in seen:
                continue
            seen.add(base)
            idx = sorted(arrays[base])
            if idx == list(range(len(idx))):
                decls.append(f"static_array<squad, {len(idx)}> {base}")
                refs.extend(f"{base}[{i}]" for i in idx)
            else:
                skipped += len(idx)
        elif ok_name(name):
            decls.append(f"squad {name}")
            refs.append(name)
    return decls, refs, skipped


def waves_of(refs):
    """Group squads by the first two name tokens, then merge into at most MAX_WAVES waves."""
    groups, key_of = [], None
    for ref in refs:
        stem = ARRAY.sub(r"\1", ref)
        stem = stem[3:] if stem.startswith("sq_") else stem
        key = "_".join(stem.split("_")[:2])
        if key != key_of:
            groups.append([])
            key_of = key
        groups[-1].append(ref)
    if len(groups) <= MAX_WAVES:
        return groups
    out, per = [], -(-len(groups) // MAX_WAVES)
    for i in range(0, len(groups), per):
        out.append([r for g in groups[i:i + per] for r in g])
    return out


def clear_expr(refs):
    return "(" + "\n        and ".join(f"{r}.alive_count() == 0" for r in refs) + ")"


# --- objectives ---------------------------------------------------------------------------------


def objective_kind(sig, ident=None):
    """The archetype a phase's `<stem>._x` rows shape, by the suffixes the stem has."""
    if "_player_objective" not in sig:
        return None
    if "_trigger_volume" in sig and "_player_trigger" in sig:
        return "trigger_volume_objective"
    if "_player_trigger" in sig:
        return "trigger_bubble_objective"
    if "_object" in sig and ident is not None:
        return "interactable_objective"
    return "generic_objective"


def phase_plan(world, phase):
    rows = phase_rows(world, phase)
    stems = {}
    for rest, r in rows.items():
        stem, _, suffix = rest.partition(".")
        stems.setdefault(stem, {})[suffix] = r
    objectives, flat_pos, triggers, monitors, locations, squad_rows = [], [], [], [], [], []
    for stem, sig in stems.items():
        if "[" in stem or not ok_name(stem):
            continue
        base = sig.get("")
        ident = (sig.get("_object") or {}).get("importIdent")
        kind = objective_kind({s for s in sig if s}, ident)
        if kind and base is not None:
            objectives.append((stem, kind, ident))
        elif set(sig) == {""}:
            tid = base["typeId"]
            if tid == T_PLAYER_OBJECTIVE:
                flat_pos.append(stem)
            elif tid == T_PLAYER_TRIGGER:
                triggers.append(stem)
            elif tid == T_PLAYER_MONITOR:
                monitors.append(stem)
            elif tid == T_LOCATION:
                locations.append(stem)
    for rest, r in rows.items():
        if "." not in rest and r["typeId"] == T_SQUAD:
            squad_rows.append((rest, T_SQUAD))
    return objectives, flat_pos, triggers, monitors, locations, squad_rows


def region_of(world, phase, regions):
    for rest in phase_rows(world, phase):
        row = phase_rows(world, phase)[rest]
        if row["typeId"] == T_LOCATION and "." not in rest:
            h = fnv1(rest)
            if h in regions:
                return rest
    return None


# --- emitting -----------------------------------------------------------------------------------


def emit_phase(world, phase, index, count, root_cls, regions):
    objectives, flat_pos, triggers, monitors, locations, squad_rows = phase_plan(world, phase)
    decls, refs, skipped_squads = squad_decls(squad_rows)
    waves = waves_of(refs)
    lines = [header(world.name, f"Phase {index + 1} of {count}: {phase}",
                    "Flow inferred from row order: objectives in row order, then the phase's own squads and triggers.")]
    loc = locations[0] if len(locations) == 1 else None
    if loc:
        lines.append(f"location {loc}")
    for stem, kind, ident in objectives:
        if kind == "trigger_bubble_objective" and loc:
            lines.append(f"{kind} {stem} bind({loc})")
        elif kind == "interactable_objective":
            lines.append(f'{kind} {stem} bind("0x{ident:08X}")')
        else:
            lines.append(f"{kind} {stem}")
    lines += [f"player_objective {p}" for p in flat_pos]
    lines += [f"player_trigger {t}" for t in triggers]
    lines += [f"player_monitor {m}" for m in monitors]
    lines += decls
    lines.append("")
    lines.append("script init(): pass")
    lines.append("")
    if index == count - 1:
        # end_game(30): follows the restored scripts' usage (unverified); the 30 is not a content value.
        lines += ["script complete():", "    c_lifetime_script_utilities.get_lifetime_sensor().end_game(30)"]
    else:
        lines.append("script complete(): pass")
    conds = [f"{t}.is_triggered()" for t in triggers] + [f"{m}.get_count() > 0" for m in monitors]
    body = []
    if index == 0:
        body += [
            "sleep_until(c_player_script_utilities.all_players_are_ready())",
            "c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.active)",
        ]
    placed = 0

    def place_next():
        nonlocal placed
        if placed >= len(waves):
            return
        if placed > 0:
            body.append(f"sleep_until_timeout({clear_expr(waves[placed - 1])}, 60)")
        body.extend(f"{r}.place()" for r in waves[placed])
        placed += 1

    for stem, kind, _ in objectives:
        place_next()
        wait = None
        if kind in ("trigger_volume_objective", "trigger_bubble_objective"):
            body += [f"{stem}.objective_begin()", f"sleep_until({stem}.is_complete())", f"{stem}.objective_end_silent()"]
            continue
        wait = clear_expr([r for w in waves[:placed] for r in w]) if placed else None
        if kind == "generic_objective":
            body.append(f"{stem}.objective_begin(nil)")
        else:
            body.append(f"{stem}.objective_begin()")
        if wait:
            body.append(f"sleep_until({wait})")
        elif kind == "generic_objective":
            body.append("sleep(5)")  # our stand-in pause where a phase has nothing to wait on (not a game value)
        if kind == "generic_objective":
            body.append(f"{stem}.complete()")
        else:
            body.append(f"sleep_until({stem}.is_complete())")
        body.append(f"{stem}.objective_end_silent()")
    for p in flat_pos:
        place_next()
        # sleep(2): our stand-in pause between active and complete for an objective with no wait (not a game value)
        body += [f"{p}.set_active()", f"sleep(2)", f"{p}.set_complete()", f"{p}.clear()"]
    while placed < len(waves):
        place_next()
    # Two waits, not one: a squad cleared (count 0) and a monitor met (count > 0) in one condition
    # cannot both be true under the lab assist, and a player would do them in either order.
    if refs:
        body.append(f"sleep_until({clear_expr(refs)})")
    if conds:
        body.append("sleep_until(" + "\n        and ".join(conds) + ")")
    if not refs and not conds and not objectives and not flat_pos:
        body.append("sleep(1)")
    if index == count - 1:
        body.append("set_activity_complete()")
    lines.append("")
    lines.append("script main():")
    lines += ["    " + b for b in body]
    stats = {"objectives": len(objectives) + len(flat_pos), "squads": len(refs), "skipped_squads": skipped_squads,
             "triggers": len(triggers), "monitors": len(monitors)}
    return "\n".join(lines) + "\n", stats


def emit_encounter(world, bundle, rows):
    """An autonomous encounter for a bundle with flat squads. Returns (text, stats) or None."""
    flat = [(r["name"], r["typeId"]) for r in rows]
    decls, refs, skipped = squad_decls(flat)
    if not refs:
        return None
    triggers = [n for n, t in flat if t == T_PLAYER_TRIGGER and ok_name(n)]
    waves = waves_of(refs)
    lines = [header(world.name, f"Encounter of bundle 0x{bundle:08X}",
                    "Autonomous: its squads are placed in waves behind its player triggers, in row order.")]
    lines.append(f"@activity_bundle(0x{bundle:08X})")
    lines.append("")
    lines += decls
    lines += [f"player_trigger {t}" for t in triggers]
    lines += ["", "@startup()", "script sc_run():"]
    for i, wave in enumerate(waves):
        if i < len(triggers):
            lines.append(f"    sleep_until({triggers[i]}.is_triggered())")
        elif i > 0:
            lines.append(f"    sleep_until_timeout({clear_expr(waves[i - 1])}, 60)")
        lines.extend(f"    {r}.place()" for r in wave)
    return "\n".join(lines) + "\n", {"squads": len(refs), "waves": len(waves), "triggers": len(triggers), "skipped_squads": skipped}


def emit_root(world, order, regions, root_name):
    hashes = sorted(world.region_hashes())

    def slice_name(phase):
        r = region_of(world, phase, regions)
        return r

    names = {}
    prev = None
    for p in order:
        names[p] = slice_name(p) or prev
        prev = names[p] or prev
    fallback = None
    if hashes:
        low = min(world.slices, key=lambda s: s["slice_set"])
        fallback = f"0x{low['region_hash']:08X}"
    out = []
    first = order[0]
    start = names[first] or fallback
    lines = [header(world.name, f"The root of {world.name}: {len(order)} phases, in the order the rows give.",
                    "Region names come from the phases' own location rows; a phase without one uses the previous phase's, "
                    "the first uses the lowest slice set's region (a stand-in).")]
    lines.append(f"@activity_bundle(0x{world.root_bundle:08X})")
    lines.append(f'@activity("{world.name}")')
    if start:
        lines.append(f'@start_slice("{start}", "{first}")')
    for p in order:
        region = names[p] or fallback
        if region:
            lines.append(f'@phase("{p}", "{region}")')
    lines.append("")
    for i, p in enumerate(order):
        lines.append(f"{root_name}_mission{i + 1} {p}")
    lines += ["", "@startup()", f"script ss_{root_name}():",
              "    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)"]
    return "\n".join(lines) + "\n"


def restored_bundles(restored):
    """Bundle hashes some restored script already runs in, and the activities restored scripts start."""
    bundles, phased, stubs = set(), set(), set()
    if not restored:
        return bundles, phased, stubs
    for root, _, files in os.walk(restored):
        for f in files:
            if not f.endswith((".es", ".bs", ".esp", ".esu")):
                continue
            text = open(os.path.join(root, f), encoding="utf8", errors="replace").read()
            for m in re.finditer(r'@activity_bundle\(\s*(?:"([^"]*)"|(0x[0-9A-Fa-f]+))', text):
                bundles.add(fnv1(m.group(1)) if m.group(1) is not None else int(m.group(2), 16))
            for m in re.finditer(r'@activity\(\s*"([^"]*)"', text):
                (phased if "@phase(" in text else stubs).add(m.group(1))
    return bundles, phased, stubs


def generate(world_json, out_root, restored_bundle_set=frozenset(), dest="generated"):
    data = json.load(open(world_json, encoding="utf8"))
    world = World(data)
    world.name = world.name or os.path.basename(world_json)[:-5]
    order = order_phases(world.phases)
    regions = world.region_hashes()
    folder = os.path.join(out_root, world.name, "es", dest, world.name)
    os.makedirs(folder, exist_ok=True)
    root_name = world.name
    summary = {"world": world.name, "phases": len(order), "encounters": 0, "phase_stats": [], "skipped_bundles": 0}
    with open(os.path.join(folder, root_name + ".es"), "w", encoding="utf8", newline="\n") as f:
        f.write(emit_root(world, order, regions, root_name))
    for i, p in enumerate(order):
        text, st = emit_phase(world, p, i, len(order), root_name, regions)
        summary["phase_stats"].append(st)
        with open(os.path.join(folder, f"{root_name}_mission{i + 1}.esp"), "w", encoding="utf8", newline="\n") as f:
            f.write(text)
    for b in world.bundles:
        if b["bundle"] in world.phase_bundles:
            continue
        if b["bundle"] in restored_bundle_set:
            summary["skipped_bundles"] += 1
            continue
        got = emit_encounter(world, b["bundle"], [r for r in b["rows"] if "." not in r["name"] or ARRAY.match(r["name"])])
        if got is None:
            continue
        text, _ = got
        with open(os.path.join(folder, f"gen_{b['bundle']:08x}.es"), "w", encoding="utf8", newline="\n") as f:
            f.write(text)
        summary["encounters"] += 1
    return summary


def classify(path, phased, stubs):
    """(include, reason) for one export file."""
    name = os.path.basename(path)[:-5]
    if name.startswith("pvp_") or name.startswith("ambient_pvp"):
        return False, "pvp"
    if name == "raid_epiphany":
        return False, "hand-authored elsewhere (King's Fall)"
    data = json.load(open(path, encoding="utf8"))
    if "bundles" not in data:
        return False, "not a world export"
    if not any(r["typeId"] == T_PHASE for b in data["bundles"] for r in b["rows"]):
        return False, "no phase rows"
    if "social" in name:
        return False, "social space"
    if name in phased:
        return False, "restored script with phases"
    return True, "restored start stub only" if name in stubs else "no restored script"


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--exports", required=True, help="folder of <world>.json content exports")
    ap.add_argument("--out", required=True, help="output folder (ps4/scripts/56578/generated)")
    ap.add_argument("--restored", help="the restored script folder: skip worlds it already runs, and bundles it covers")
    ap.add_argument("--world", action="append", help="only these worlds (their restored status is not checked)")
    ap.add_argument("--list", action="store_true", help="print the include/skip table only")
    args = ap.parse_args(argv)
    bundles, phased, stubs = restored_bundles(args.restored)
    files = sorted(f for f in os.listdir(args.exports) if f.endswith(".json") and f != "index.json")
    if args.world:
        files = [f for f in files if f[:-5] in args.world]
    table, made = [], []
    for f in files:  # one at a time: the exports are large and the disk is shared
        path = os.path.join(args.exports, f)
        if args.world:
            include, reason = True, "requested"
        else:
            include, reason = classify(path, phased, stubs)
        table.append((f[:-5], include, reason))
        if include and not args.list:
            made.append(generate(path, args.out, bundles))
    for name, include, reason in table:
        print(("include" if include else "skip   ") + f"\t{name}\t{reason}")
    if made:
        print(f"generated {len(made)} worlds", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
