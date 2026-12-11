// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The Last Array (act_cosmo_m4_dome_c) and The Warmind (act_cosmo_m2_dome_c): the gates open by themselves. The Last Array's
// gate (o_door01) and auto door (o_auto_door02) go to device position 1 with nothing to wait for, the satellite objects to 0
// and then 1, the o2 console to 0.28 once used; The Warmind's basement door goes to 1 a fixed time after the pipe room's
// first pair is dead and the o3a console to 1 a fixed time after the last wave. Values and timings are the 56578 reference
// script's. The replays need the private content export (D1_BUNDLES_DIR) and skip without it. Offline: the host's own object
// rows in a script replay with synthetic assisted squads and uses. Nothing here says a door opens in game.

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
const LA = "act_cosmo_m4_dome_c";
const WM = "act_cosmo_m2_dome_c";
const esDir = (w) => join(SCRIPTS, w, "es", w, w);

describe("script text", () => {
  it("The Last Array opens the gate and the auto door unconditionally and the console after its use", () => {
    const a = readFileSync(join(esDir(LA), "enc_dome_a_m4.es"), "utf8");
    assert.match(a, /def open_gate\(\):\n {4}o_door01\.create\(\)\n {4}o_door01\.set_device_position\(1\)/);
    const c = readFileSync(join(esDir(LA), "enc_dome_c_m4.es"), "utf8");
    assert.match(c, /def open_auto_door\(\):\n {4}o_auto_door02\.create\(\)\n {4}o_auto_door02\.set_device_position\(1\)/);
    assert.match(c, /sleep_until\(obj_placement_m4_o2\.used\(\)\).*\n {4}obj_placement_m4_o2\._object\.set_device_position\(0\.28\)/);
  });
  it("The Warmind opens the basement door 1.3 s after the first pair and the console 13.3 s after the waves", () => {
    const t = readFileSync(join(esDir(WM), "enc_dome_c_m2.es"), "utf8");
    const at = (s) => {
      const i = t.indexOf(s);
      assert.ok(i >= 0, `has ${s}`);
      return i;
    };
    const order = [
      'fight([sq_fallen_piperoom01a, sq_fallen_piperoom01b], [])',
      "sleep(1.3)",
      "o_basement_door01.set_device_position(1)",
      "sleep(3)",
      'fight([sq_fallen_piperoom02a, sq_fallen_piperoom02b], [])',
    ].map(at);
    assert.deepEqual(order, [...order].sort((x, y) => x - y));
    const w = t.slice(t.indexOf("script sc_fallen_waves_run():"), t.indexOf("def waves_cleared"));
    assert.ok(w.indexOf("waves_done = true") < w.indexOf("sleep(13.3)"), "the objective does not wait for the console");
    assert.ok(w.indexOf("sleep(13.3)") < w.indexOf("obj_placement_m2_o3a._object.set_device_position(1)"));
  });
});

const skip = bundlesPathFor(LA, process.env) ? false : "no content export (set D1_BUNDLES_DIR)";
if (skip) console.log(`# skipped: ${skip}`);


const logged = (messages, re) => messages.filter((m) => m.type === "log" && re.test(m.text));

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
  const messages = [];
  const writes = []; // { key, position, t, interactable } in the order the host sends them
  const logs = []; // { t, text }
  const record = (list, t) => {
    for (const m of list) {
      if (m.type === "log") logs.push({ t: t / session.tickHz, text: m.text });
      if (m.type !== "rows") continue;
      for (const c of m.changes) {
        if (c.kind !== "object" || !c.state?.device) continue;
        writes.push({ key: `${c.item.bundle}:${c.item.typeIndex}`, position: c.state.device.position, t: t / session.tickHz, interactable: Boolean(c.state.interactable) });
      }
    }
  };
  const first = [...session.handle({ type: "start" }), ...session.handle({ key: "0", type: "player_spawned" })];
  messages.push(...first);
  record(first, 0);
  for (let tick = 1; tick <= seconds * session.tickHz; tick++) {
    const out = session.handle({ now: tick, type: "tick" });
    record(out, tick);
    messages.push(...out);
  }
  return { logs, messages, writes };
}

const when = (logs, re) => {
  const l = logs.find((x) => re.test(x.text));
  assert.ok(l, `a log matching ${re}`);
  return l.t;
};



describe("The Last Array's doors on the content export", { skip }, () => {
  it("the gate, the auto door, the satellites and the console reach their positions", async () => {
    const { logs, writes, messages } = await replay(LA, 600);
    assert.equal(logged(messages, /o_door01 .*device position/).length, 1, "the gate is written once");
    assert.equal(logged(messages, /o_auto_door02 .*device position/).length, 1, "the auto door is written once");
    assert.equal(logged(messages, /o_hei_satellite_event_a01 .*device position/).length, 2, "satellite a01: 0, then 1");
    assert.equal(logged(messages, /o_hei_satellite_event_a02 .*device position/).length, 2, "satellite a02: 0, then 1");
    assert.equal(logged(messages, /obj_placement_m4_o2\._object .*device position/).length, 1, "the console is written once");
    const pos = writes.map((w) => w.position);
    assert.ok(pos.includes(1), "a device reaches 1");
    assert.ok(pos.some((p) => Math.abs(p - 0.28) < 1e-6), "the console reaches 0.28");
    assert.ok(pos.some((p) => p === 0), "the satellites start at 0");
    assert.equal(writes.length, 6, "gate, auto door, console, a01 (0 then 1 in one step), a02 twice");
    // the gate is open from the first phase's start, before anything else is written
    assert.equal(writes[0].position, 1);
    assert.ok(writes[0].t < 2, `the gate opens at the start (${writes[0].t})`);
    // both doors are open before the first phase's first objective is done (ours: the auto door is opened beside the gate)
    const o1a = when(logs, /main:\d+ obj_m4_o1a\.reached\(\)/);
    assert.equal(writes[1].position, 1);
    assert.notEqual(writes[0].key, writes[1].key);
    assert.ok(writes[0].t < o1a && writes[1].t < o1a, "the gate and the auto door are open before o1a is done");
    // the console is written once the o2 placement is used, the satellites 3 s apart
    const used = when(logs, /sc_o2_console_state:\d+ obj_placement_m4_o2\.used\(\)/);
    const console_ = writes.find((w) => Math.abs(w.position - 0.28) < 1e-6);
    assert.ok(console_.t >= used && console_.t - used < 1, "0.28 as the use is seen");
    // a01 goes to 0 and 1 in one step (one row), a02 to 0 and, 3 s later, 1
    const [sat1, sat2a, sat2b] = writes.slice(3);
    assert.equal(sat1.position, 1, "satellite a01 ends at 1");
    assert.equal(sat2a.position, 0, "satellite a02 starts at 0");
    assert.equal(sat2b.key, sat2a.key);
    assert.equal(sat2b.position, 1);
    assert.ok(Math.abs(sat2b.t - sat2a.t - 3) < 0.5, "a02 goes to 1 3 s after 0");
  });
});

describe("The Warmind's doors on the content export", { skip }, () => {
  it("the basement door goes to 1, then the console goes to 1 13.3 s after the waves", async () => {
    const { logs, writes, messages } = await replay(WM, 900);
    const door = logged(messages, /o_basement_door01 .*device position/);
    const console_ = logged(messages, /obj_placement_m2_o3a\._object .*device position/);
    assert.equal(door.length, 1, "the basement door is written once");
    assert.equal(console_.length, 1, "the console is written once");
    assert.equal(writes.length, 2);
    assert.deepEqual(writes.map((w) => w.position), [1, 1]);
    assert.ok(!writes[0].interactable, "the first write is the plain door object");
    assert.ok(writes[0].t < writes[1].t, "the door opens before the console");
    assert.ok(writes[1].interactable, "the second write is the console (an object with an interactable)");
    const pair = when(logs, /sc_pipe_room:\d+ squads_dead.*sq_fallen_piperoom01a, sq_fallen_piperoom01b reported dead/);
    assert.ok(Math.abs(writes[0].t - pair - 1.3) < 0.5, `the door opens 1.3 s after the pair (${writes[0].t - pair})`);
    const waves = when(logs, /sc_fallen_waves_run:\d+ squads_dead.*sq_fallen_wave03a, sq_fallen_wave03b reported dead/);
    assert.ok(Math.abs(writes[1].t - waves - 13.3) < 0.5, `the console opens 13.3 s after the waves (${writes[1].t - waves})`);
  });
});
