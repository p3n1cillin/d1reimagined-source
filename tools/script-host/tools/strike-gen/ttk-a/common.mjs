// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { HDR, OUT, loadWorld, write, wrapComment, HELPERS, WAIT_FALL } from "./lib.mjs";
const BS = String.fromCharCode(92);

// The three objective classes are written when the script ends: a class is written only if a phase uses it, and an
// objective whose export holds <phase>.<objective>._nav_point uses the class's _nav variant (the same text plus the nav
// point member, its activation before set_active() and its clearing in finish()).
const classes = new Map(); // path -> text
const used = new Set(); // paths of the classes a phase instantiates
const worlds = new Map();
const names = (W) => {
  if (!worlds.has(W)) worlds.set(W, new Set(loadWorld(W).j.bundles.flatMap((b) => b.rows.map((r) => r.name))));
  return worlds.get(W);
};
const NAV_NOTE = "# The objective also has a navigation point (row <phase>.<objective>._nav_point): the waypoint it shows while it is active,\n# set before the objective goes active and cleared when it is finished.\n";
function navVariant(text, W, base) {
  const head = `es${BS}${W}${BS}${W}_${base}.esu`;
  if (!text.includes(head)) throw new Error(`class text has no ${head}`);
  let out = text.replace(head, `es${BS}${W}${BS}${W}_${base}_nav.esu`);
  out = out.replace("\nplayer_objective _player_objective\n", `\n${NAV_NOTE}\nplayer_objective _player_objective\n`);
  const at = out.indexOf("\n\ndef ");
  out = `${out.slice(0, at)}\nnav_point _nav_point${out.slice(at)}`;
  out = out.replace("    _player_objective.set_active()", "    _player_objective.nav_point_activate(_nav_point)\n    _player_objective.set_active()");
  return out.replace("    _player_objective.set_complete()\n", "    _player_objective.set_complete()\n    _player_objective.nav_point_clear()\n");
}
function useClasses(W, row, text) {
  const dir = `${OUT}/${W}/es/${W}`;
  const wired = text.replace(new RegExp(`^${W}_(objective|goto_area|goto) ([A-Za-z0-9_]+)$`, "gm"), (line, base, name) => {
    if (!names(W).has(`${row}.${name}._nav_point`) || !names(W).has(`${row}.${name}._player_objective`)) return line;
    const path = `${dir}/${W}_${base}_nav.esu`;
    if (!classes.has(path)) classes.set(path, navVariant(classes.get(`${dir}/${W}_${base}.esu`), W, base));
    used.add(path);
    return `${W}_${base}_nav ${name}`;
  });
  for (const m of wired.matchAll(new RegExp(`^${W}_(objective|goto_area|goto)(_nav)? [A-Za-z0-9_]+$`, "gm"))) used.add(`${dir}/${W}_${m[1]}${m[2] ?? ""}.esu`);
  return wired;
}
process.on("exit", () => {
  for (const [path, text] of classes) if (used.has(path)) write(path, text);
});

export function esus(W) {
  const dir = `${OUT}/${W}/es/${W}`;
  const write = (path, text) => classes.set(path, text);
  write(`${dir}/${W}_objective.esu`, HDR + `#
# es${BS}${W}${BS}${W}_objective.esu
#
# A phase objective as the bundle keeps it: the player objective and the two
# lines (sequences) beside it (rows <phase>.<objective>._player_objective,
# ._incoming_sequence and ._completion_sequence). The phase that owns it decides
# when it is done. Our name and our order; Bungie's are unknown.
#
# Open values: how long a line may hold the objective before it moves on is not
# known from the rows or any capture; 15 s is our placeholder.

player_objective _player_objective
sequence _incoming_sequence
sequence _completion_sequence

# The incoming line starts as the objective is shown, and the objective goes
# active once the line has played (or the placeholder limit runs out).
def announce():
    _incoming_sequence.start()
    _player_objective.set_incoming()
    sleep_until_timeout(_incoming_sequence.is_done(), 15)  # open value (see above)
    _player_objective.set_active()

# The objective is marked complete first; it is hidden once the completion line
# has played (or the placeholder limit runs out).
def finish():
    _player_objective.set_complete()
    _completion_sequence.start()
    sleep_until_timeout(_completion_sequence.is_done(), 15)  # open value (see above)
    _player_objective.clear()
`);
  write(`${dir}/${W}_goto.esu`, HDR + `#
# es${BS}${W}${BS}${W}_goto.esu
#
# A phase objective that ends where a party walks into its volume (rows
# <phase>.<objective>._player_objective, ._incoming_sequence, ._completion_sequence,
# ._player_trigger and ._trigger_volume). Our name; the line limits are the same open
# value as in ${W}_objective.esu.

player_objective _player_objective
sequence _incoming_sequence
sequence _completion_sequence
trigger_volume _trigger_volume
player_trigger _player_trigger bind(_trigger_volume)

def announce():
    _incoming_sequence.start()
    _player_objective.set_incoming()
    sleep_until_timeout(_incoming_sequence.is_done(), 15)  # open value (see ${W}_objective.esu)
    _player_objective.set_active()

def reached():
    return _player_trigger.is_triggered()

def finish():
    _player_objective.set_complete()
    _completion_sequence.start()
    sleep_until_timeout(_completion_sequence.is_done(), 15)  # open value (see ${W}_objective.esu)
    _player_objective.clear()
`);
  write(`${dir}/${W}_goto_area.esu`, HDR + `#
# es${BS}${W}${BS}${W}_goto_area.esu
#
# A phase objective with a player trigger but no volume row of its own (rows
# <phase>.<objective>._player_objective, ._incoming_sequence, ._completion_sequence and
# ._player_trigger). The phase binds the trigger to the location row it holds
# (bind_area, called from the phase's user_import). Our name; the line limits are the
# open value of ${W}_objective.esu.

player_objective _player_objective
sequence _incoming_sequence
sequence _completion_sequence
player_trigger _player_trigger

def bind_area(area):
    _player_trigger.import_only_bind(area)

def announce():
    _incoming_sequence.start()
    _player_objective.set_incoming()
    sleep_until_timeout(_incoming_sequence.is_done(), 15)  # open value (see ${W}_objective.esu)
    _player_objective.set_active()

def reached():
    return _player_trigger.is_triggered()

def finish():
    _player_objective.set_complete()
    _completion_sequence.start()
    sleep_until_timeout(_completion_sequence.is_done(), 15)  # open value (see ${W}_objective.esu)
    _player_objective.clear()
`);
}
const rg = (r) => (/^0x/i.test(r) ? r : `"${r}"`);
export function root(W, { bundle, title, activityNote, orderNote, start, phases, descs }) {
  const dir = `${OUT}/${W}/es/${W}`;
  const list = phases.map(([row], i) => `#   ${W}_mission${i + 1}.esp  ${row.padEnd(Math.max(...phases.map((p) => p[0].length)))}  ${descs[i]}`).join("\n");
  const body = HDR + `#
# es${BS}${W}${BS}${W}.es
#
` + wrapComment(`${title} (world ${W}; ${activityNote}). The root starts nothing of its own: it declares the ${phases.length} phase rows of its bundle (named ${bundle}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the row names of the content export; it is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order and their names carry no numbers: the order, the start slice and the slice of each phase come from the live capture (Xbox 360, build 51539) of this same world (label capture; README, "Phase order"), read for the objectives it shows going active and the slices the party moves through; the flow inside a phase is read from row names and is ours.`) + `#
${list}
#
# The encounters are in the folder beside this file, each in the bundle whose group id its
# @activity_bundle names (README, "Bundle names").

@activity_bundle("${bundle}")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes; a public slice set whose name was not found is written as its region hash).
${wrapComment((orderNote).split(String.fromCharCode(10)).map((l) => l.replace(/^# ?/, '')).join(' ')).trimEnd()}
@activity("${W}")
@start_slice(${rg(start[0])}, "${start[1]}")
${phases.map(([row, region]) => `@phase("${row}", ${rg(region)})`).join("\n")}

${phases.map(([row], i) => `${W}_mission${i + 1} ${row}`).join("\n")}

@startup()
script ss_${W}():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
`;
  write(`${dir}/${W}.es`, body);
}
export function mission(W, n, total, row, comment, decls, body, extra = "", end = false) {
  decls = useClasses(W, row, decls);
  write(`${OUT}/${W}/es/${W}/${W}/${W}_mission${n}.esp`, HDR + `#
# es${BS}${W}${BS}${W}${BS}${W}_mission${n}.esp
#
` + wrapComment(`Phase ${n} of ${total}, ${row}: ${comment}`) + `
${decls.trim()}

script init(): pass

${end ? `script complete():
    c_lifetime_script_utilities.get_lifetime_sensor().end_game(30)  # convention from the restored scripts, unverified` : "script complete(): pass"}
${extra}
${body.trim()}
`);
}
export function encounter(W, file, bundleExpr, comment, decls, body, { waitFall = false } = {}) {
  write(`${OUT}/${W}/es/${W}/${W}/${file}.es`, HDR + `#
# es${BS}${W}${BS}${W}${BS}${file}.es
#
` + wrapComment(comment) + `
@activity_bundle(${bundleExpr})
${decls.trim()}

${HELPERS}${waitFall ? WAIT_FALL : ""}
${body.trim()}
`);
}
