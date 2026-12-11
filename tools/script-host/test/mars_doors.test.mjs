// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Exclusion Zone (act_mars_m01_valley), The Garden's Spire (act_mars_m05_warbase) and The Black Garden (act_mars_m07_lowergarden): the doors and
// cages open by themselves. The garage door and lights, the Ghost's cages, the valley's warp gate, the gatehouse's doors, the upper garden's door and
// the heart's door are created and set to a device position as the 56578 reference script does, in our own scripts; the values, the order and the
// times are the reference's, the trigger is ours where a reference object is not written. The replays need the private content export
// (D1_BUNDLES_DIR) and skip without it. Offline: the host's own object rows in a script replay with synthetic assisted squads, triggers and uses.
// Nothing here says a door opens in game.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { loadBullshcript } from "../src/bullshcript.mjs";
import { IncidentTable } from "../src/incidents.mjs";
import { ScriptSet, synthesiseLifetimeBinders } from "../src/scripts.mjs";
import { ActivitySession, bundlesPathFor, readBundlesFile } from "../src/session.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPTS = resolve(HERE, "../../../ps4/scripts/56578");
const M01 = "act_mars_m01_valley";
const M05 = "act_mars_m05_warbase";
const M07 = "act_mars_m07_lowergarden";
const esDir = (w) => join(SCRIPTS, w, "es", w, w);
const text = (w, file) => readFileSync(join(esDir(w), file), "utf8");

describe("script text", () => {
  it("Exclusion Zone creates the door and lights shut, the control and the cages, and opens the door after the cage", () => {
    const p = text(M01, "enc_plains_m01.es");
    assert.match(p, /def place_garage\(\):\n {4}o_door\.create\(\)\n {4}o_lights\.create\(\)/);
    const order = [
      "sleep(6)", "o_garage_holo_control.create()", "sleep(14)", "o_sparrow_terminal_cage.create()", "o_garage_holo_control.set_device_position(1)",
      "sleep(3)", "o_sparrow_terminal_cage.set_device_position(1)", "sleep_until(sp_placement_control.used())", "o_door.set_device_position(1)", "o_lights.set_device_position(1)",
    ].map((s) => p.indexOf(s, p.indexOf("script sc_garage_control")));
    assert.ok(order.every((i) => i >= 0), "every step is there");
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
    const c = text(M01, "enc_checkpoint_m01.es");
    assert.match(c, /script sc_ghost_cage\(\):\n {4}sleep\(11\)\n {4}o_checkpoint_ghost_cage\.create\(\)\n {4}sleep\(4\)\n {4}o_checkpoint_ghost_cage\.set_device_position\(1\)/);
    const v = text(M01, "enc_valley_amb1.es");
    assert.match(v, /@activity_bundle\("enc_valley_amb1"\)/);
    assert.match(text(M01, "../act_mars_m01_valley_gate.esu"), /def place\(\):\n {4}o_sunken_warpgate\.create\(\)\n {4}o_sunken_warpgate\.set_device_position\(0\)/);
  });
  it("The Garden's Spire creates its doors at 0 and sets them as the waves and the button go", () => {
    const g = text(M05, "enc_gatehouse_m05.es");
    const w = g.slice(g.indexOf("script sc_gatehouse_waves():"), g.indexOf("def begin_ambush_door"));
    const at = (s) => {
      const i = w.indexOf(s);
      assert.ok(i >= 0, `has ${s}`);
      return i;
    };
    const order = [
      "place_squads([sq_wave_1_a, sq_wave_1_b]", "mc_door_left.set_device_position(1)", "mc_door_right.set_device_position(1)", "mc_door_a.create()", "mc_door_b.create()",
      "o_device_invis_ambush.set_device_position(1)", "place_squads([sq_wave_2_a, sq_wave_2_b]", "mc_door_left.set_device_position(0)", "mc_door_right.set_device_position(0)",
    ].map(at);
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
    assert.match(g, /script sc_ambush_door\(\):\n {4}sleep\(0\.7\)\n {4}ambush_door\.set_device_position\(1\)/);
    assert.match(text(M05, "act_mars_m05_warbase_mission5.esp"), /sleep_until\(pf_placement_button_door\.used\(\)\)\n {4}enc_gatehouse_m05\.begin_ambush_door\(\)\n {4}sleep_until\(enc_gatehouse_m05\.ambush_door_opened\(\)\)/);
  });
  it("The Black Garden opens the upper garden's door after the boss and the heart's door 27 s after the key's lasers", () => {
    const u = text(M07, "enc_uppergarden_m07.es");
    assert.match(u, /sleep_until\(squads_dead\(\[sq_boss\], \[\]\)\)\n {4}sleep\(1\)\n {4}o_door_lowergarden\.set_device_position\(1\)/);
    const l = text(M07, "enc_lowergarden_m07.es");
    const k = l.slice(l.indexOf("script sc_kiosk_devices"));
    const order = [
      "sleep(1)", "set_device_position(0.1)", "sleep(5)", "set_device_position(1)", "o_block.set_device_position(0)", "sleep(3)", "sp_specops_door.place_key()", "sleep(27)", "sp_specops_door.open_door()",
    ].map((s) => k.indexOf(s));
    assert.ok(order.every((i) => i >= 0));
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
    // the block only comes up while the kiosk has not been used
    assert.match(l, /if not kiosk_seen:\n {8}block_up = true/);
  });
});

const skip = bundlesPathFor(M01, process.env) ? false : "no content export (set D1_BUNDLES_DIR)";
if (skip) console.log(`# skipped: ${skip}`);

async function replay(world, seconds) {
  const bs = await loadBullshcript();
  const bundles = readBundlesFile(bundlesPathFor(world, process.env));
  const synth = synthesiseLifetimeBinders(ScriptSet.fromDir(bs.api, join(SCRIPTS, world)), bundles);
  const session = await ActivitySession.create({
    activity: world,
    assist: { kinds: new Set(["squad", "trigger", "interactable", "cinematic", "ready"]), seconds: 20 }, // ours
    bs,
    bundles,
    emit: () => undefined,
    incidents: IncidentTable.load(),
    phaseIndex: 0,
    scripts: synth.scripts,
  });
  const logs = []; // { t, text } in script seconds
  const record = (list, t) => {
    for (const m of list) if (m.type === "log") logs.push({ t: t / session.tickHz, text: m.text });
  };
  record([...session.handle({ type: "start" }), ...session.handle({ key: "0", type: "player_spawned" })], 0);
  for (let tick = 1; tick <= seconds * session.tickHz; tick++) record(session.handle({ now: tick, type: "tick" }), tick);
  return logs;
}

const esc = (s) => s.replace(/[.\\[\]()]/g, "\\$&");
// every device write, creation and deletion of an object, as the host logs it: { t, name, kind: "pos" | "make" | "gone", value }
function deviceEvents(logs) {
  const out = [];
  for (const l of logs) {
    let m = /^lua (\S+) t4#\d+ device position ([0-9.]+) stamp/.exec(l.text);
    if (m) out.push({ t: l.t, name: m[1], kind: "pos", value: Number(m[2]) });
    else if ((m = /^lua (\S+) t4#\d+ object present/.exec(l.text))) out.push({ t: l.t, name: m[1], kind: "make" });
    else if ((m = /^lua (\S+) t4#\d+ object absent .*delete_object/.exec(l.text))) out.push({ t: l.t, name: m[1], kind: "gone" });
  }
  return out;
}
const ev = (events, name, kind, value) => {
  const list = events.filter((e) => e.name === name && e.kind === kind && (value === undefined || Math.abs(e.value - value) < 0.01));
  return list;
};
const one = (events, name, kind, value) => {
  const list = ev(events, name, kind, value);
  assert.equal(list.length, 1, `${name} ${kind} ${value ?? ""} once (${list.length})`);
  return list[0].t;
};
const objective = (logs, re, what) => {
  const l = logs.find((x) => re.test(x.text) && x.text.includes(what));
  assert.ok(l, `a log for ${re} ${what}`);
  return l.t;
};
const incoming = (logs, name) => objective(logs, new RegExp(`${esc(name)}\\._player_objective t32#\\d+ player objective incoming`), name);
const complete = (logs, name) => objective(logs, new RegExp(`${esc(name)}\\._player_objective t32#\\d+ player objective complete`), name);
const threadStart = (logs, name) => {
  const l = logs.find((x) => x.text === `lua thread ${name} start`);
  assert.ok(l, `thread ${name} starts`);
  return l.t;
};
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.5, `${what}: ${a} vs ${b}`);

describe("Exclusion Zone's doors and cages on the content export", { skip }, () => {
  it("the garage opens before the kill, the Ghost's cage and the warp gate before the objectives beyond them", async () => {
    const logs = await replay(M01, 900);
    const e = deviceEvents(logs);
    // the door and lights stand shut before the vent objective starts
    assert.ok(one(e, "o_door", "make") <= incoming(logs, "phase_plains_intro.sp_objective_vent") + 0.5);
    assert.ok(one(e, "o_lights", "make") <= incoming(logs, "phase_plains_intro.sp_objective_vent") + 0.5);
    // the control 6 s after the thread starts, the cage 14 s after that with the control at 1, the cage at 1 3 s later
    const t0 = threadStart(logs, "sc_garage_control");
    near(one(e, "o_garage_holo_control", "make"), t0 + 6, "the control appears 6 s in");
    near(one(e, "o_sparrow_terminal_cage", "make"), t0 + 20, "the cage appears 14 s later");
    near(one(e, "o_garage_holo_control", "pos", 1), t0 + 20, "the control goes to 1 with the cage");
    const cage = one(e, "o_sparrow_terminal_cage", "pos", 1);
    near(cage, t0 + 23, "the cage goes to 1 3 s later");
    // the door and the lights go to 1 after the cage, before the kill objective is announced
    const door = one(e, "o_door", "pos", 1);
    assert.equal(one(e, "o_lights", "pos", 1), door, "the door and the lights open together");
    assert.ok(door >= cage, "after the cage");
    assert.ok(door < incoming(logs, "phase_plains_base.sp_objective_kill"), "before the kill objective is announced");
    // the Ghost's cage: 11 s after the console is used it is created, 4 s later it is at 1, before the loot objective ends
    const used = threadStart(logs, "sc_ghost_cage");
    near(one(e, "o_checkpoint_ghost_cage", "make"), used + 11, "the Ghost's cage appears 11 s after the console");
    near(one(e, "o_checkpoint_ghost_cage", "pos", 1), used + 15, "the Ghost's cage goes to 1 4 s later");
    assert.ok(used >= complete(logs, "phase_checkpoint.sp_objective_console"), "the cage follows the console");
    // the warp gate: created at 0 as the valley phase starts, at 1 before the monitor objective ends
    const gate0 = one(e, "scp_specops_gate.o_sunken_warpgate", "pos", 0);
    const gate1 = one(e, "scp_specops_gate.o_sunken_warpgate", "pos", 1);
    assert.ok(gate0 < gate1);
    assert.ok(gate1 < complete(logs, "phase_valley.sp_objective_monitor"), "the warp gate is open before the monitor is done");
    assert.ok(gate0 >= complete(logs, "phase_checkpoint_boss.sp_objective_loot"), "the valley phase places it");
  });
});

describe("The Garden's Spire's doors on the content export", { skip }, () => {
  it("the side doors follow the waves and the ambush door opens before the way to the warbase", async () => {
    const logs = await replay(M05, 1500);
    const e = deviceEvents(logs);
    // all four at 0 as the gatehouse phase starts
    const starts = ["mc_door_left", "mc_door_right", "ambush_door", "o_device_invis_ambush"].map((n) => ev(e, n, "pos", 0)[0].t);
    for (const t of starts) near(t, starts[0], "created together");
    assert.ok(starts[0] <= incoming(logs, "phase_6_gatehouse.pf_trigger_wall") + 0.5, "shut before the wall objective");
    // the first wave: the side doors and the device to 1, two more doors appear
    const w1 = threadStart(logs, "sc_gatehouse_waves");
    for (const n of ["mc_door_left", "mc_door_right", "o_device_invis_ambush"]) near(one(e, n, "pos", 1), w1, `${n} goes to 1 as wave 1 is placed`);
    near(one(e, "mc_door_a", "make"), w1, "mc_door_a appears with wave 1");
    near(one(e, "mc_door_b", "make"), w1, "mc_door_b appears with wave 1");
    // the second wave: the side doors back to 0
    const w2 = logs.find((l) => /^lua sq_wave_2_a t1#\d+ bodies=/.test(l.text)).t;
    near(ev(e, "mc_door_left", "pos", 0).at(-1).t, w2, "the left door goes to 0 as wave 2 is placed");
    near(ev(e, "mc_door_right", "pos", 0).at(-1).t, w2, "the right door goes to 0 as wave 2 is placed");
    assert.ok(w2 > w1);
    // the ambush door: 0.7 s after the button is used, the two extra doors go, before the way to the warbase
    const ambush = one(e, "ambush_door", "pos", 1);
    near(one(e, "mc_door_a", "gone"), ambush, "the extra doors go with it");
    near(ambush, threadStart(logs, "sc_ambush_door") + 0.7, "0.7 s after the button");
    assert.ok(ambush > w2, "after the waves");
    assert.ok(ambush < incoming(logs, "phase_7_warbase_goto.pf_objective_goto"), "before the way to the warbase");
    assert.ok(ambush < complete(logs, "phase_6_gatehouse.pf_objective_button_door"), "before the button objective is done");
  });
});

describe("The Black Garden's doors on the content export", { skip }, () => {
  it("the upper garden's door follows the boss, the glyph devices their timings, the heart's door the key", async () => {
    const logs = await replay(M07, 2500);
    const e = deviceEvents(logs);
    // the upper garden's door: created shut with the phase, 1 s after the boss is dead, before the lower garden's goto
    const dead = logs.find((l) => /sc_pit_door:\d+ squads_dead\(\[sq_boss\]/.test(l.text)).t;
    const door = one(e, "o_door_lowergarden", "pos", 1);
    near(door, dead + 1, "1 s after the boss");
    assert.ok(one(e, "o_door_lowergarden", "make") < dead, "shut before the boss dies");
    assert.ok(door < complete(logs, "phase_uppergarden.sp_objective_kill"), "before the kill objective is done");
    assert.ok(door < incoming(logs, "phase_lowergarden.sp_objective_goto"), "before the way down");
    // the controls and the heart's door stand shut from the start of the lower garden
    near(one(e, "o_device_control_east", "pos", 0), one(e, "o_device_control_west", "pos", 0), "created together");
    const heartDoor = "sp_specops_door.o_door";
    assert.ok(one(e, heartDoor, "make") <= incoming(logs, "phase_lowergarden.sp_objective_glyphs") + 1.5);
    // the west glyph: cage, 4 s, control 1, 2 s, scaffolding and eye, cage 1, 1 s, cage gone
    const cageW = one(e, "o_west_ghost_cage", "make");
    near(one(e, "o_device_control_west", "pos", 1), cageW + 4, "the west control 4 s after its cage");
    const scaffold = one(e, "sp_specops_door.o_scaffolding", "pos", 1);
    near(scaffold, cageW + 6, "the scaffolding 2 s after the control");
    near(one(e, "sp_specops_door.o_tower_eye", "make"), scaffold, "the eye with it");
    near(one(e, "o_west_ghost_cage", "pos", 1), scaffold, "the west cage goes to 1 with it");
    near(one(e, "o_west_ghost_cage", "gone"), scaffold + 1, "and is gone 1 s later");
    // the east glyph: cage, 2 s, control 1, 2 s, tower and cage 1, 1 s, cage gone
    const cageE = one(e, "o_east_ghost_cage", "make");
    near(one(e, "o_device_control_east", "pos", 1), cageE + 2, "the east control 2 s after its cage");
    near(one(e, "sp_specops_door.o_tower", "make"), cageE + 4, "the tower 2 s after the control");
    near(one(e, "o_east_ghost_cage", "pos", 1), cageE + 4, "the east cage goes to 1 with it");
    // the scaffolding goes back to 0 3 s after the hydra is dead
    assert.equal(ev(e, "sp_specops_door.o_scaffolding", "pos", 0).filter((x) => x.t > scaffold).length, 1, "the scaffolding goes down once");
    // the kiosk: 0.1, 5 s, 1; the key and its lasers 3 s after that; the door 27 s later; the lasers 4 s after the door
    const kiosk = "sp_placement_kiosk._object";
    const k1 = one(e, kiosk, "pos", 0.1);
    near(one(e, kiosk, "pos", 1), k1 + 5, "the kiosk reaches 1 after 5 s");
    const key = one(e, "sp_specops_door.o_key", "make");
    near(key, k1 + 8, "the key 3 s later");
    near(one(e, "sp_specops_door.o_key_lasers", "make"), key, "the lasers with it");
    const open = one(e, heartDoor, "pos", 1);
    near(open, key + 27, "the heart's door 27 s after the lasers");
    near(one(e, "sp_specops_door.o_key_lasers", "gone"), open + 4, "the lasers go 4 s after the door");
    // the door is open before the heart objective is done, and the block has not come up (the kiosk was used before the hydra fell)
    assert.ok(open < complete(logs, "phase_lowergarden.sp_objective_heart_goto"), "before the heart objective is done");
    assert.equal(ev(e, "o_block", "pos").length, 0, "no block once the kiosk has been used");
  });
});
