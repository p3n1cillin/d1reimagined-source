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
  // a collect_loot_objective's shape: a native Loot row's count, read by a threshold wait
  assist_loot: `loot obj
squad sq_after
${common}
script main():
    obj.create()
    sleep_until(obj.get_count() >= 2)
    sq_after.place()
`,
  // a writer only another script of its file wakes, and that one is the thread the host never ran
  // (the writer, its starter and the variable live in the bundle's own file, below)
  assist_chain: `encounter_handle assist_chain
${common}
script main():
    sleep_until(assist_chain.captain_is_dead())
`,
  // a wait mixing an assistable read with a variable the held-back chain writes
  assist_mixed: `player_trigger pt_m
encounter_handle assist_mixed
squad sq_after
${common}
script main():
    sleep_until(pt_m.is_triggered() and assist_mixed.cap_dead)
    sq_after.place()
`,
  // the same wait, but the held-back writer never sets the variable
  assist_mixed_nowrite: `player_trigger pt_m
encounter_handle assist_mixed_nowrite
squad sq_after
${common}
script main():
    sleep_until(pt_m.is_triggered() and assist_mixed_nowrite.cap_dead)
    sq_after.place()
`,
  // a variable only a def writes, the def run by a script thread that is itself waiting
  assist_def: `squad sq_after
${common}
script main():
    sleep_until(assist_def.n_done > 0)
    sq_after.place()
`,
};

// text added to a bundle's own .es
const BUNDLE_EXTRA = {
  assist_chain: `
squad sq_s
bool cap_dead = false

def captain_is_dead():
    return cap_dead

@startup()
script sc_start():
    sleep_until(sq_s.alive_count() > 0)
    sc_cap.wake()

script sc_cap():
    cap_dead = true
`,
};

BUNDLE_EXTRA.assist_def = `
squad sq_d
int n_done = 0

def finish(x):
    n_done = n_done + x

def wrap_finish():
    finish(1)

@startup()
script sc_runner():
    sleep_until(sq_d.alive_count() > 0)
    wrap_finish()
`;

BUNDLE_EXTRA.assist_mixed = BUNDLE_EXTRA.assist_chain;
BUNDLE_EXTRA.assist_mixed_nowrite = BUNDLE_EXTRA.assist_chain.replace("    cap_dead = true", "    if sq_s.alive_count() > 99:\n        cap_dead = true");

const FILES = [
  ...SYNTHETIC_FILES,
  ...Object.entries(MISSIONS).map(([name, body]) => ({ path: `es/testland/${name}/${name}_m1.esp`, text: body })),
  ...Object.keys(MISSIONS).map((name) => ({ path: `es/testland/${name}/${name}.es`, text: header(name) + (BUNDLE_EXTRA[name] ?? "") })),
  // another bundle's file with a script of the same name as the chain's starter
  {
    path: "es/testland/assist_chain/assist_chain_other.es",
    text: `@activity_bundle("assist_chain_other")

@startup()
script sc_start():
    pass
`,
  },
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

describe("assist: a Loot row's get_count", { skip }, () => {
  it("classifyRead takes a Loot row's get_count as an interactable count", () => {
    // synthetic type ids for this unit test, not game values
    const types = { Loot: 21, PlayerMonitor: 3 };
    assert.deepEqual(classifyRead({ path: "obj._loot", row: { typeId: 21 }, types }, "get_count"), {
      count: true,
      kind: "interactable",
    });
    assert.equal(classifyRead({ path: "x", row: { typeId: 22 }, types }, "get_count"), undefined);
  });

  it("a wait on obj.get_count() >= 2 is released by the assist", async () => {
    const s = await started("assist_loot", seconds5());
    const out = run(s, 40);
    assert.ok(assistLines(out).length >= 1, JSON.stringify(logs(out).slice(-5)));
    assert.ok(placed(out).length > 0, "the script went past the wait");
    assert.ok(s.assistList().every((a) => a.kinds.includes("interactable")));
  });
});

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
  const bundleOf = (s, file) => s.scripts.files.find((f) => f.path.endsWith(file)).activityBundle >>> 0;
  // held: the thread named sc_start is shown as ready in `bundle` (default: the chain file's own);
  // extra: threads added to the snapshot
  async function chain(kinds, { bundle, extra = [] } = {}) {
    const { assist } = assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "5", D1_AH_SCRIPTS_ASSIST_KINDS: kinds });
    const s = await started("assist_chain", assist);
    const own = bundleOf(s, "assist_chain/assist_chain.es");
    const snapshot = s.runtime.debugSnapshot.bind(s.runtime);
    s.runtime.debugSnapshot = () => {
      const snap = snapshot();
      return {
        ...snap,
        threads: [
          ...snap.threads.map((t) =>
            t.name === "sc_start" || (bundle !== undefined && t.name === "ss_assist_chain") ? { ...t, bundle: (bundle ?? own).toString(16), state: "ready", waitingOn: undefined } : t
          ),
          ...extra,
        ],
      };
    };
    s.handle({ bundles: [0x1badcafe], type: "active_bundles" });
    s.own = own;
    return s;
  }

  it("the trigger kind makes the starter's bundle active", async () => {
    const s = await chain("trigger");
    const out = run(s, 15);
    const line = assistLines(out).find((m) => /captain_is_dead\(\)/.test(m.text));
    assert.ok(line, JSON.stringify(logs(out).slice(-5)));
    assert.match(line.text, new RegExp(`\\[trigger=bundle ${s.own.toString(16)} active: the client never entered`));
    assert.ok(s.activeBundles.has(s.own));
  });

  it("a thread of the same name in another file's bundle is not activated", async () => {
    const s = await chain("trigger", { bundle: 0xabc });
    const out = run(s, 15);
    assert.ok(!s.activeBundles.has(0xabc), "the other bundle stays inactive");
    assert.equal(assistLines(out).length, 0, JSON.stringify(logs(out).slice(-3)));
    assert.match(s.assist.writersNote("assist_chain.captain_is_dead()", undefined), /no live thread$/);
  });

  it("an instance's dotted thread of the writer file's name is not a starter", async () => {
    const s = await chain("trigger", { extra: [{ bundle: "abc", name: "some_instance.sc_start", state: "ready" }] });
    s.activeBundles.add(s.own); // the real starter is in an active bundle
    s.assist.writersNote("assist_chain.captain_is_dead()", undefined);
    assert.ok(!s.activeBundles.has(0xabc));
    assert.match(s.assist.writersNote("assist_chain.captain_is_dead()", undefined), /no live thread$/);
  });

  it("with the trigger kind left out the starter is only named", async () => {
    const s = await chain("cinematic");
    const out = run(s, 15);
    const line = logs(out).find((m) => /reads nothing assistable/.test(m.text));
    assert.ok(line, JSON.stringify(logs(out).slice(-5)));
    assert.match(
      line.text,
      new RegExp(`cap_dead is written by sc_cap \\(assist_chain\\.es\\): (?:.*; )?sc_start of the same file is held back, bundle ${s.own.toString(16)}`)
    );
    assert.equal(assistLines(out).length, 0);
  });

  it("a starter whose bundle is active is not a reason", async () => {
    const s = await chain("trigger");
    s.activeBundles.add(s.own);
    const note = s.assist.writersNote("assist_chain.captain_is_dead()", undefined);
    assert.match(note, /cap_dead is written by sc_cap \(assist_chain\.es\): no live thread$/);
  });
});

describe("assist: a wait mixing an assistable read with a held-back writer's variable", { skip }, () => {
  async function mixed(kinds, active = true, name = "assist_mixed") {
    const { assist } = assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "5", D1_AH_SCRIPTS_ASSIST_KINDS: kinds });
    const s = await started(name, assist);
    if (active) s.handle({ bundles: [0x1badcafe], type: "active_bundles" });
    s.own = s.scripts.files.find((f) => f.path.endsWith(`${name}/${name}.es`)).activityBundle >>> 0;
    return s;
  }
  it("activates the writer's bundle, keeps the trigger override, and releases", async () => {
    const s = await mixed("trigger,squad");
    assert.ok(!s.activeBundles.has(s.own));
    const out = run(s, 40);
    const lines = assistLines(out).filter((m) => /pt_m|is_triggered/.test(m.text));
    assert.ok(s.activeBundles.has(s.own), JSON.stringify(logs(out).slice(-5)));
    assert.match(lines[0].text, new RegExp(`bundle ${s.own.toString(16)} active`));
    assert.match(lines[0].text, /native reads stay overridden/);
    assert.equal(lines.length, 2, JSON.stringify(logs(out).map((m) => m.text).slice(-8)));
    assert.match(lines[1].text, /\[trigger=true\/0\]/);
    assert.ok(placed(out).length > 0, "the wait ended");
  });
  it("activates the writer's bundle but holds, logging not released once, when the writer never sets the variable", async () => {
    const s = await mixed("trigger,squad", true, "assist_mixed_nowrite");
    const out = run(s, 80);
    assert.ok(s.activeBundles.has(s.own), "the writer's bundle was activated");
    assert.equal(placed(out).length, 0, "the wait must not be released");
    assert.equal(assistLines(out).filter((m) => /\[trigger=true/.test(m.text)).length, 0);
    const held = logs(out).filter((m) => /not released/.test(m.text));
    assert.equal(held.length, 1, JSON.stringify(logs(out).map((m) => m.text).slice(-8)));
    assert.match(held[0].text, /cap_dead/);
  });
  it("an unrelated bundle is not activated", async () => {
    const s = await mixed("trigger");
    s.activeBundles.add(0xabc);
    run(s, 40);
    assert.deepEqual([...s.assist.extraBundles], [s.own]);
  });
  it("with the writer not held back the diagnostic names it and nothing is activated", async () => {
    const s = await mixed("trigger");
    s.activeBundles.add(s.own);
    const out = run(s, 40);
    assert.equal(s.assist.extraBundles.size, 0);
    const line = logs(out).find((m) => /not released/.test(m.text));
    assert.ok(line, JSON.stringify(logs(out).slice(-5)));
    assert.match(line.text, /cap_dead is written by/);
  });
  it("without the knob nothing is installed", async () => {
    const s = await started("assist_mixed", undefined);
    s.handle({ bundles: [0x1badcafe], type: "active_bundles" });
    const out = run(s, 40);
    assert.equal(assistLines(out).length, 0);
    assert.equal(placed(out).length, 0);
  });
});

describe("assist: a variable written by a def that a waiting script thread runs", { skip }, () => {
  async function def(kinds) {
    const { assist } = assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "5", D1_AH_SCRIPTS_ASSIST_KINDS: kinds });
    const s = await started("assist_def", assist);
    s.handle({ bundles: [0x1badcafe], type: "active_bundles" });
    s.activeBundles.add(s.scripts.files.find((f) => f.path.endsWith("assist_def/assist_def.es")).activityBundle >>> 0);
    return s;
  }
  it("names the calling thread (through a def of its own) instead of 'no live thread'", async () => {
    const s = await def("trigger");
    const out = run(s, 15);
    assert.equal(placed(out).length, 0, "nothing releases the wait");
    const line = logs(out).find((m) => /n_done/.test(m.text) && /reads nothing assistable/.test(m.text));
    assert.ok(line, JSON.stringify(logs(out).slice(-5)));
    assert.match(line.text, /n_done is written by sc_runner \(assist_def\.es\) runs finish: waits on sq_d\.alive_count\(\) > 0/);
    assert.doesNotMatch(line.text, /no live thread/);
  });
  it("a def nothing calls still reads 'no live thread'", async () => {
    const s = await def("trigger");
    s.assist.session.scripts.files.find((f) => f.path.endsWith("assist_def/assist_def.es")).text += "\ndef orphan():\n    n_done = 9\n";
    assert.match(s.assist.writersNote("assist_def.n_done > 0", undefined), /orphan \(assist_def\.es\): no live thread$/);
  });
  it("the caller resolution is note-only: activeBundles is the same with and without it", async () => {
    // a held-back dotted instance thread and a held-back thread of another bundle both name the calling script
    const outcome = async (resolve) => {
      const s = await def("trigger");
      if (!resolve) s.assist.callersOf = () => new Set();
      const snapshot = s.runtime.debugSnapshot.bind(s.runtime);
      s.runtime.debugSnapshot = () => {
        const snap = snapshot();
        return {
          ...snap,
          threads: [
            ...snap.threads,
            { bundle: "abc", name: "some_instance.sc_runner", state: "ready" },
            { bundle: "def", name: "sc_runner", state: "ready" },
          ],
        };
      };
      const out = run(s, 30);
      return { active: [...s.activeBundles].sort((x, y) => x - y), extra: [...s.assist.extraBundles], assists: assistLines(out).length };
    };
    const without = await outcome(false);
    const withIt = await outcome(true);
    assert.deepEqual(withIt, without);
    assert.ok(!withIt.active.includes(0xabc) && !withIt.active.includes(0xdef));
  });
  it("with the squad kind the runner is released and the wait ends", async () => {
    const s = await def("trigger,squad");
    const out = run(s, 30);
    assert.ok(placed(out).length > 0, JSON.stringify(logs(out).map((m) => m.text).slice(-6)));
    assert.ok(assistLines(out).some((m) => /alive_count\(\) > 0/.test(m.text)));
  });
});

describe("assist: a monitor's released count is reported as the client's", () => {
  it("reports a count above 0 once, for the monitor the condition read; 0 reports nothing", () => {
    const reported = [];
    const runtime = { reportPlayerMonitor: (item, n) => reported.push([item, n]) };
    const assist = Object.create(Assist.prototype);
    assist.session = { log: () => undefined, runtime };
    assist.monitorMarks = new Map();
    const pm = { path: "pf.pm", row: { bundle: 5, name: "pm_volume", typeIndex: 9 } };
    assert.deepEqual(assist.reportMonitors({ mode: { num: 1 }, monitors: [pm, pm] }), ["pm_volume=1"]);
    assert.deepEqual(reported, [[{ bundle: 5, typeIndex: 9 }, 1]]);
    assert.deepEqual(assist.reportMonitors({ mode: { num: 0 }, monitors: [pm] }), []);
    assert.equal(reported.length, 1);
  });

  // a runtime double with a world record per key
  function fake() {
    const records = new Map();
    const runtime = {
      reportPlayerMonitor: (item, n) => {
        const key = `${(item.bundle >>> 0).toString(16)}:${item.typeIndex}`;
        records.set(key, { ...(records.get(key) ?? {}), monitorCount: n });
      },
      world: { at: (key) => records.get(key) },
    };
    const assist = Object.create(Assist.prototype);
    assist.session = { log: () => undefined, runtime };
    assist.monitorMarks = new Map();
    return { assist, records };
  }
  const pm2 = { path: "pf.pm", row: { bundle: 5, name: "pm_volume", typeIndex: 9 } };

  it("a later wait on it released at 0 drops the assist's own report", () => {
    const { assist, records } = fake();
    assist.reportMonitors({ mode: { num: 1 }, monitors: [pm2] });
    assert.equal(records.get("5:9").monitorCount, 1);
    assist.reportMonitors({ mode: { num: 0 }, monitors: [pm2] });
    assert.equal(records.get("5:9").monitorCount, undefined);
    assist.reportMonitors({ mode: { num: 0 }, monitors: [pm2] }); // nothing left to drop
  });

  it("a client's report since the assist's own stays", () => {
    const { assist, records } = fake();
    assist.reportMonitors({ mode: { num: 1 }, monitors: [pm2] });
    assist.session.runtime.reportPlayerMonitor({ bundle: 5, typeIndex: 9 }, 2); // the client's own
    assist.reportMonitors({ mode: { num: 0 }, monitors: [pm2] });
    assert.equal(records.get("5:9").monitorCount, 2);
  });
});
