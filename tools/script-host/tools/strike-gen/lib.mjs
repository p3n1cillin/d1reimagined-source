// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fnv1, load } from "./h.mjs";

// the committed scripts: <repo>/ps4/scripts/56578 (this file is <repo>/tools/script-host/tools/strike-gen/lib.mjs)
export const OUT = fileURLToPath(new URL("../../../../ps4/scripts/56578", import.meta.url));
export const HDR = "# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project\n# SPDX-License-Identifier: GPL-2.0-or-later\n";

export function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text.replace(/\r/g, ""));
}
export const wrap = (text, width = 96) => {
  const out = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const w of para.split(/\s+/).filter(Boolean)) {
      if ((line + " " + w).trim().length > width) { out.push(line); line = w; } else line = (line + " " + w).trim();
    }
    out.push(line);
  }
  return out;
};
export const comment = (text) => wrap(text).map((l) => (l ? `# ${l}` : "#")).join("\n");

// the content export of one world, indexed by bundle name
export class World {
  constructor(world) {
    this.world = world;
    this.j = load(world);
  }
  bundle(name) {
    // a name (its FNV-1 is the group id) or, for a bundle no name was found for, the group id itself
    const id = typeof name === "number" ? name >>> 0 : fnv1(name);
    const b = this.j.bundles.find((x) => (x.bundle >>> 0) === id);
    if (!b) throw new Error(`no bundle ${name}`);
    return b;
  }
}

// rows of a bundle with array detection
export class Rows {
  constructor(bundle) {
    this.byName = new Map(bundle.rows.map((r) => [r.name, r]));
    this.arrays = new Map(); // base -> count
    for (const r of bundle.rows) {
      const m = /^(.*)\[(\d+)\]$/.exec(r.name);
      if (m) this.arrays.set(m[1], Math.max(this.arrays.get(m[1]) ?? 0, Number(m[2]) + 1));
    }
    this.rows = bundle.rows;
  }
  has(n) { return this.byName.has(n) || this.arrays.has(n); }
  type(n) { return this.byName.get(n)?.typeId ?? this.byName.get(`${n}[0]`)?.typeId; }
  bases(typeId, re) {
    const seen = new Set();
    for (const r of this.rows) {
      if (r.typeId !== typeId || r.name.includes(".")) continue;
      const base = r.name.replace(/\[\d+\]$/, "");
      if (!re || re.test(base)) seen.add(base);
    }
    return [...seen];
  }
}

// an encounter bundle's script
export class Enc {
  constructor(world, bundle, file) {
    this.bundle = bundle;
    this.rows = new Rows(world.bundle(bundle));
    this.file = file;
    this.decls = []; // [type, name]
    this.declared = new Set();
    this.bools = [];
  }
  decl(type, name) {
    if (this.declared.has(name)) return name;
    if (!this.rows.has(name)) throw new Error(`${this.bundle}: no row ${name}`);
    this.declared.add(name);
    this.decls.push([type, name]);
    return name;
  }
  sq(...pats) {
    const singles = [], arrays = [];
    for (const p of pats) {
      const names = typeof p === "string" ? [p] : this.rows.bases(1, p);
      if (names.length === 0) throw new Error(`${this.bundle}: nothing matches ${p}`);
      for (const n of names) {
        this.decl("squad", n);
        (this.rows.arrays.has(n) ? arrays : singles).push(n);
      }
    }
    return { singles, arrays };
  }
  list(l) { return `[${l.join(", ")}]`; }
  call(fn, pats) { const { singles, arrays } = this.sq(...pats); return `${fn}(${this.list(singles)}, ${this.list(arrays)})`; }
  F(...p) { return this.call("fight", p); }
  P(...p) { return this.call("place_squads", p); }
  D(...p) { return this.call("squads_dead", p); }
  member(name) { return this.decl("squad_member", name); }
  obj(...names) { names.forEach((n) => this.decl("object", n)); }
  mon(...names) { names.forEach((n) => this.decl("player_monitor", n)); }
  trig(...names) {
    for (const spec of names) {
      const [pt, tv0] = spec.split(":");
      const tv = tv0 ?? pt.replace(/^pt_/, "tv_");
      this.decl("trigger_volume", tv);
      this.decl("player_trigger", pt);
      this.bind ??= new Map();
      this.bind.set(pt, tv);
    }
  }
  emitDecls(extraLines = []) {
    const out = [];
    for (const b of this.bools) out.push(`bool ${b}`);
    for (const [type, name] of this.decls) {
      const n = this.rows.arrays.get(name);
      const t = n ? `static_array<${type}, ${n}>` : type;
      out.push(type === "player_trigger" ? `${t} ${name} bind(${this.bind.get(name)})` : `${t} ${name}`);
    }
    return out.concat(extraLines).join("\n");
  }
}

export const HELPERS = `def place_group(squads):
    for sq in squads:
        sq.place()

def place_arrays(groups):
    for group in groups:
        for sq in group:
            sq.place()

def place_squads(squads, groups):
    place_group(squads)
    place_arrays(groups)

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

def arrays_dead(groups):
    for group in groups:
        for sq in group:
            if sq.alive_count() > 0:
                return false
    return true

def squads_dead(squads, groups):
    return group_dead(squads) and arrays_dead(groups)

# Place a group (single squads and arrays of squads) and wait for it to be dead.
def fight(squads, groups):
    place_squads(squads, groups)
    sleep_until(squads_dead(squads, groups))

# A boss killed before it is seen standing must not hang the phase: wait
# briefly for it to stand, then for it to fall.
def wait_fall(boss):
    sleep_until_timeout(boss.is_alive(), 30)  # open value: ours
    sleep_until(not boss.is_alive())`;

// ---- phase side -------------------------------------------------------------
export class Phase {
  constructor(world, bundle, name) {
    this.rows = new Rows(world.bundle(bundle));
    this.name = name;
    this.decls = [];
  }
  has(sub) { return this.rows.byName.has(`${this.name}.${sub}`); }
  // feature flags of an objective row group
  flags(o) {
    return { inc: this.has(`${o}._incoming_sequence`), comp: this.has(`${o}._completion_sequence`), trig: this.has(`${o}._player_trigger`), vol: this.has(`${o}._trigger_volume`), nav: this.has(`${o}._nav_point`) };
  }
}

export const classKey = (f) => `${f.inc ? "i" : ""}${f.comp ? "c" : ""}${f.trig ? "t" : ""}${f.vol ? "v" : ""}`;
// An objective whose export holds the row <objective>._nav_point has a class of its own: the same text plus the nav point member and its calls.
export function classSuffix(f) {
  const k = classKey(f);
  const base = { ic: "objective", ictv: "goto", ict: "goto_area", i: "objective_short", "": "objective_bare" }[k] ?? `objective_${k}`;
  return f.nav ? `${base}_nav` : base;
}

export function objectiveClass(world, f) {
  const cls = `${world}_${classSuffix(f)}`;
  const lines = [HDR.trim(), "#", `# es\\${world}\\${cls}.esu`, "#"];
  const what = [
    "player objective" + (f.inc ? ", its incoming line (sequence)" : "") + (f.comp ? ", its completion line (sequence)" : ""),
    f.trig ? "a player trigger" + (f.vol ? " and its volume" : " with no volume row of its own (the phase binds it to a location row it holds, bind_area)") : "",
    f.nav ? "a navigation point (the waypoint the objective shows while it is active)" : "",
  ].filter(Boolean).join("; ");
  lines.push(comment(`A phase objective as the bundle keeps it (rows <phase>.<objective>._player_objective${f.inc ? ", ._incoming_sequence" : ""}${f.comp ? ", ._completion_sequence" : ""}${f.trig ? ", ._player_trigger" : ""}${f.vol ? " and ._trigger_volume" : ""}${f.nav ? " and ._nav_point" : ""}): ${what}. The phase that owns it decides when it is done. Our name and our order; Bungie's are unknown. Open values: how long a line may hold the objective before it moves on is not known from the rows or any other source; 15 s is our placeholder.`));
  lines.push("");
  lines.push("player_objective _player_objective");
  if (f.inc) lines.push("sequence _incoming_sequence");
  if (f.comp) lines.push("sequence _completion_sequence");
  if (f.vol) lines.push("trigger_volume _trigger_volume");
  if (f.trig) lines.push(f.vol ? "player_trigger _player_trigger bind(_trigger_volume)" : "player_trigger _player_trigger");
  if (f.nav) lines.push("nav_point _nav_point");
  lines.push("");
  if (f.trig && !f.vol) lines.push("def bind_area(area):\n    _player_trigger.import_only_bind(area)\n");
  lines.push("def announce():");
  if (f.inc) {
    lines.push("    _incoming_sequence.start()", "    _player_objective.set_incoming()", "    sleep_until_timeout(_incoming_sequence.is_done(), 15)  # open value (see above)");
  } else lines.push("    _player_objective.set_incoming()");
  if (f.nav) lines.push("    _player_objective.nav_point_activate(_nav_point)");
  lines.push("    _player_objective.set_active()", "");
  if (f.trig) lines.push("def reached():\n    return _player_trigger.is_triggered()\n");
  lines.push("def finish():", "    _player_objective.set_complete()");
  if (f.nav) lines.push("    _player_objective.nav_point_clear()");
  if (f.comp) lines.push("    _completion_sequence.start()", "    sleep_until_timeout(_completion_sequence.is_done(), 15)  # open value (see above)");
  lines.push("    _player_objective.clear()");
  return { cls, text: lines.join("\n") + "\n" };
}

export const CARRY_CLASS = (world, what) => `${HDR.trim()}
#
# es\\${world}\\${world}_carry.esu
#
${comment(`A carry prefab as the bundle keeps it (rows <name>.carry_object, .o_receptacle_start, .o_receptacle_end, .interact_object and .carry_holder_filter): the object the party carries, its two receptacles and the object the party uses to pick it up. ${what} The script places the objects and is done once a player has used the interact object (the interactable is bound to it). The carrying itself, the holder filter and the receptacles' effects are not written. Our name for the class.`)}

object carry_object
object o_receptacle_start
object o_receptacle_end
object interact_object
object_filter carry_holder_filter
interactable _use

def user_import():
    _use.import_only_bind(interact_object)

def arm():
    carry_object.create()
    o_receptacle_start.create()
    o_receptacle_end.create()
    interact_object.create()
    _use.enable_all_players()

def used():
    return _use.is_active()
`;
