// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The lab assist (D1_AH_SCRIPTS_ASSIST) on three more player-only waits: get_active() on an
// object the player uses, a writer thread only a held-back script of its file starts, a named
// member's is_bound(), and a player monitor's released count standing for a player in the
// volume. The scripts are invented for these tests. Skips when no built BullShcript checkout
// is found.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Assist, assistFromEnv, classifyRead } from "../src/assist.mjs";
import { findBullshcript, loadBullshcript } from "../src/bullshcript.mjs";
import { IncidentTable } from "../src/incidents.mjs";
import { ScriptSet } from "../src/scripts.mjs";
import { ActivitySession } from "../src/session.mjs";
import { SYNTHETIC_FILES } from "./synthetic.mjs";

const skip = findBullshcript() ? false : "no built BullShcript checkout (set D1_BULLSHCRIPT_DIR)";

const header = (name) => `@activity_bundle("${name}")
@activity("${name}")
@start_slice("test_plaza", "p0")
@phase("p0", "test_plaza")
${name}_m1 p0

@startup()
script ss_${name}():
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.active)
`;

const common = `
script init():
    pass

script complete():
    pass
`;

const MISSIONS = {
  // a boss waited for with is_bound(): to stand, then to fall
  assist_bound: `squad sq_boss
squad_member sq_boss__boss
squad sq_after
${common}
script main():
    sleep_until(sq_boss__boss.is_bound())
    sq_boss.place()
    sleep(1)
    sleep_until(not sq_boss__boss.is_bound())
    sq_after.place()
`,
  // a node the player shoots: not is_alive() on a world object
  assist_node: `object node
squad sq_after
${common}
script main():
    node.create()
    sleep_until(not node.is_alive())
    sq_after.place()
`,
  // a writer only another script of its file wakes, and that one is the thread the host never ran
  assist_chain: `squad sq_s
bool cap_dead = false
${common}
def captain_is_dead():
    return cap_dead

script main():
    sleep_until(captain_is_dead())

@startup()
script sc_start():
    sleep_until(sq_s.alive_count() > 0)
    sc_cap.wake()

script sc_cap():
    cap_dead = true
`,
};

const FILES = [
  ...SYNTHETIC_FILES,
  ...Object.entries(MISSIONS).map(([name, body]) => ({ path: `es/testland/${name}/${name}_m1.esp`, text: body })),
  ...Object.keys(MISSIONS).map((name) => ({ path: `es/testland/${name}/${name}.es`, text: header(name) })),
];

async function started(activity, assist) {
  const bs = await loadBullshcript();
  const s = await ActivitySession.create({
    activity,
    assist,
    bs,
    emit: () => undefined,
    incidents: new IncidentTable(),
    scripts: new ScriptSet(bs.api, FILES),
  });
  s.handle({ type: "start" });
  s.handle({ key: "7", type: "player_spawned" });
  return s;
}

function run(s, seconds) {
  const all = [];
  for (let i = 0; i < seconds * 10; i++) all.push(...s.handle({ now: s.ticks + 1, type: "tick" }));
  return all;
}

const logs = (msgs) => msgs.filter((m) => m.type === "log");
const assistLines = (msgs) => logs(msgs).filter((m) => m.text.startsWith("⚠ ASSIST (lab, synthetic):"));
const placed = (msgs) =>
  msgs
    .filter((m) => m.type === "rows")
    .flatMap((m) => m.changes)
    .filter((c) => c.kind === "squad" && c.state.placedAt !== undefined);
const seconds5 = () => assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "5" }).assist;

describe("classifyRead: get_active and is_bound", () => {
  const types = { Actor: 11, EncounterBinding: 61, Object: 1, PlayerMonitor: 3 };
  const at = (path, typeId) => ({ path, row: typeId === undefined ? undefined : { typeId }, types });
  it("get_active on an Object row or an encounter_binding is the interactable kind", () => {
    assert.deepEqual(classifyRead(at("node._object", 61), "get_active"), { count: false, kind: "interactable" });
    assert.deepEqual(classifyRead(at("node", 1), "get_active"), { count: false, kind: "interactable" });
    assert.equal(classifyRead(at("x", 3), "get_active"), undefined);
    assert.equal(classifyRead(at("x"), "get_active"), undefined);
  });
  it("is_bound is a squad read on a named member only", () => {
    assert.deepEqual(classifyRead(at("boss", 11), "is_bound"), { count: false, kind: "squad" });
    assert.equal(classifyRead(at("chest", 1), "is_bound"), undefined);
  });
  it("is_alive on a world object is the opt-in destructible kind", () => {
    assert.deepEqual(classifyRead(at("chest", 1), "is_alive"), { count: false, kind: "destructible" });
    assert.deepEqual(classifyRead(at("boss", 11), "is_alive"), { count: false, kind: "squad" });
  });
  it("destructible is not in the default kinds and is enabled by naming it", () => {
    assert.ok(!assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "5" }).assist.kinds.has("destructible"));
    const all = "squad,trigger,interactable,cinematic,ready,destructible";
    const on = assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "5", D1_AH_SCRIPTS_ASSIST_KINDS: all });
    assert.deepEqual(on.problems, []);
    assert.ok(on.assist.kinds.has("destructible"));
    // the host passes its own copy under the sidecar's names
    const host = assistFromEnv({ D1_SCRIPT_ASSIST_SECONDS: "5", D1_SCRIPT_ASSIST_KINDS: all });
    assert.ok(host.assist.kinds.has("destructible"));
  });
});

describe("assist: a named member's is_bound()", { skip }, () => {
  it("a wait for it to stand is a read override only; a wait for it to fall reports it spent", async () => {
    const s = await started("assist_bound", seconds5());
    const out = run(s, 30);
    const list = s.assistList();
    assert.equal(list.length, 2, JSON.stringify(logs(out).slice(-5)));
    assert.equal(list[0].override, "true/0");
    assert.deepEqual(list[0].cleared, [], "standing is not a death");
    assert.equal(list[1].override, "false");
    assert.equal(list[1].cleared.length, 1, "the fall is reported");
    assert.ok(placed(out).length > 0);
  });
});

describe("assist: a destroyed world object", { skip }, () => {
  it("is never released by the default kinds", async () => {
    const s = await started("assist_node", seconds5());
    const out = run(s, 20);
    assert.equal(assistLines(out).length, 0, JSON.stringify(logs(out).slice(-3)));
    assert.equal(placed(out).length, 0);
  });
  it("is released as false with destructible enabled", async () => {
    const { assist } = assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "5", D1_AH_SCRIPTS_ASSIST_KINDS: "destructible" });
    const s = await started("assist_node", assist);
    const out = run(s, 20);
    assert.equal(assistLines(out).length, 1, JSON.stringify(logs(out).slice(-3)));
    assert.deepEqual(s.assistList()[0].kinds, ["destructible"]);
    assert.equal(s.assistList()[0].override, "false");
    assert.ok(placed(out).length > 0);
  });
});

describe("assist: a writer started by a held-back script of its file", { skip }, () => {
  // sc_cap never started: sc_start, the thread that wakes it, is the one the host never ran
  async function chain(kinds) {
    const { assist } = assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "5", D1_AH_SCRIPTS_ASSIST_KINDS: kinds });
    const s = await started("assist_chain", assist);
    const snapshot = s.runtime.debugSnapshot.bind(s.runtime);
    s.runtime.debugSnapshot = () => {
      const snap = snapshot();
      return {
        ...snap,
        threads: snap.threads.map((t) =>
          t.name === "sc_start" ? { ...t, bundle: "abc", state: "ready", waitingOn: undefined } : t
        ),
      };
    };
    s.handle({ bundles: [0x1badcafe], type: "active_bundles" });
    return s;
  }

  it("the trigger kind makes the starter's bundle active", async () => {
    const s = await chain("trigger");
    const out = run(s, 15);
    const line = assistLines(out).find((m) => /captain_is_dead\(\)/.test(m.text));
    assert.ok(line, JSON.stringify(logs(out).slice(-5)));
    assert.match(line.text, /\[trigger=bundle abc active: the client never entered/);
    assert.ok(s.activeBundles.has(0xabc));
  });

  it("with the trigger kind left out the starter is only named", async () => {
    const s = await chain("cinematic");
    const out = run(s, 15);
    const line = logs(out).find((m) => /reads nothing assistable/.test(m.text));
    assert.ok(line, JSON.stringify(logs(out).slice(-5)));
    assert.match(
      line.text,
      /cap_dead is written by sc_cap \(assist_chain_m1\.esp\): no live thread; sc_start of the same file is held back, bundle abc/
    );
    assert.equal(assistLines(out).length, 0);
  });

  it("a starter whose bundle is active is not a reason", async () => {
    const s = await chain("trigger");
    s.activeBundles.add(0xabc);
    const note = s.assist.writersNote("captain_is_dead()", undefined);
    assert.match(note, /cap_dead is written by sc_cap \(assist_chain_m1\.esp\): no live thread$/);
  });
});

describe("assist: a monitor's released count is reported as the client's", () => {
  it("reports a count above 0 once, for the monitor the condition read; 0 reports nothing", () => {
    const reported = [];
    const runtime = { reportPlayerMonitor: (item, n) => reported.push([item, n]) };
    const assist = Object.create(Assist.prototype);
    assist.session = { log: () => undefined, runtime };
    const pm = { path: "pf.pm", row: { bundle: 5, name: "pm_volume", typeIndex: 9 } };
    assert.deepEqual(assist.reportMonitors({ mode: { num: 1 }, monitors: [pm, pm] }), ["pm_volume=1"]);
    assert.deepEqual(reported, [[{ bundle: 5, typeIndex: 9 }, 1]]);
    assert.deepEqual(assist.reportMonitors({ mode: { num: 0 }, monitors: [pm] }), []);
    assert.equal(reported.length, 1);
  });
});
