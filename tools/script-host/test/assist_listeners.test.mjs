// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The lab assist (D1_AH_SCRIPTS_ASSIST) on what assist.test.mjs does not cover: an
// interactable_incident_listener bound by import_only_bind, a boss squad member's is_alive()
// and health fraction, and the diagnostic for a wait that reads only a script variable
// (the writer thread named, and a writer held back by active_bundles). Skips when no built
// BullShcript checkout is found.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assistFromEnv, classifyRead } from "../src/assist.mjs";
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
  // an interactable_objective's shape: the listener is bound by import_only_bind and counted
  assist_listener: `interactable_incident_listener _incident_listener
squad sq_after
${common}
script main():
    _incident_listener.import_only_bind("button_a")
    sleep_until(_incident_listener.get_count() > 0)
    sq_after.place()
`,
  // a boss: not is_alive() only counts once the script itself has placed it
  assist_boss: `squad sq_boss
squad_member sq_boss__boss
squad sq_after
bool placed = false
${common}
script main():
    sleep_until(placed and not sq_boss__boss.is_alive())
    sq_after.place()

@startup()
script sc_place():
    sleep(3)
    sq_boss.place()
    placed = true
`,
  assist_health: `squad sq_boss
squad_member sq_boss__boss
squad sq_after
${common}
script main():
    sleep_until(sq_boss__boss.get_health_fraction() < 0.6)
    sleep_until(sq_boss__boss.get_health_fraction() > 0.2 and sq_boss__boss.get_health_fraction() < 0.3)
    sq_after.place()
`,
  // sleep_until_cleared's shape: the wait, a pause, then a plain `if` on the same count
  assist_recheck: `squad sq_wave
squad sq_after
${common}
script main():
    sq_wave.place()
    while true:
        sleep_until(sq_wave.alive_count() == 0)
        sleep(2)
        if sq_wave.alive_count() == 0:
            break
    sq_after.place()
`,
  // a second wave of the same squad: the first release must not pin it dead
  assist_rewave: `squad sq_wave
squad sq_after
${common}
script main():
    sq_wave.place()
    sleep_until(sq_wave.alive_count() == 0)
    sleep(2)
    sq_wave.place()
    sleep(2)
    sleep_until(sq_wave.alive_count() == 0)
    sleep(2)
    if sq_wave.alive_count() == 0:
        sq_after.place()
`,
  // main waits on a script variable only sc_w sets, and sc_w waits on a squad count
  assist_var: `squad sq_w
squad sq_after
bool w_done = false
${common}
script main():
    sleep_until(w_done)
    sq_after.place()

@startup()
script sc_w():
    sleep_until(sq_w.alive_count() > 0)
    w_done = true
`,
};

const FILES = [
  ...SYNTHETIC_FILES,
  ...Object.entries(MISSIONS).map(([name, body]) => ({
    path: `es/testland/${name}/${name}_m1.esp`,
    text: body,
  })),
  ...Object.keys(MISSIONS).map((name) => ({
    path: `es/testland/${name}/${name}.es`,
    text: header(name),
  })),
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

// The synthetic instances belong to no bundle, so nothing is ever held back by active_bundles:
// the snapshot says the writer thread's bundle is one the active set does not name.
function holdBack(s, thread, bundle) {
  const snapshot = s.runtime.debugSnapshot.bind(s.runtime);
  s.runtime.debugSnapshot = () => {
    const snap = snapshot();
    return {
      ...snap,
      threads: snap.threads.map((t) =>
        t.name === thread ? { ...t, bundle: bundle.toString(16), state: "ready", waitingOn: undefined } : t
      ),
    };
  };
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

describe("assist: listeners, bosses and variable waits", { skip }, () => {
  it("an interactable_incident_listener's get_count() > 0 is released as the interactable kind", async () => {
    const s = await started("assist_listener", seconds5());
    const out = run(s, 10);
    assert.equal(assistLines(out).length, 1, JSON.stringify(logs(out).slice(-5)));
    assert.ok(placed(out).length > 0);
    assert.deepEqual(s.assistList()[0].kinds, ["interactable"]);
    assert.equal(s.assistList()[0].override, "true/1");
  });

  it("not is_alive() on a squad member waits for the script's own placement, then the false mode releases it", async () => {
    const s = await started("assist_boss", seconds5());
    const out = run(s, 30);
    assert.equal(assistLines(out).length, 1, JSON.stringify(logs(out).slice(-5)));
    assert.ok(placed(out).length > 0);
    const [a] = s.assistList();
    assert.deepEqual(a.kinds, ["squad"]);
    assert.equal(a.override, "false");
    assert.ok(a.t > 3, `not before the script placed the boss at 3 s: ${a.t}`);
  });

  it("a health fraction is read as 0..1: < 0.6 by 0, a 0.2..0.3 window by 0.25", async () => {
    const s = await started("assist_health", seconds5());
    const out = run(s, 30);
    const list = s.assistList();
    assert.equal(list.length, 2, JSON.stringify(logs(out).slice(-5)));
    assert.equal(list[0].override, "true/0");
    assert.equal(list[1].override, "true/0 frac 0.25");
    assert.ok(placed(out).length > 0);
  });

  it("a variable wait names the thread that sets it and what that thread waits on", async () => {
    const { assist } = assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "5", D1_AH_SCRIPTS_ASSIST_KINDS: "cinematic" });
    const s = await started("assist_var", assist);
    const out = run(s, 15);
    const line = logs(out).find((m) => /reads nothing assistable/.test(m.text));
    assert.ok(line, JSON.stringify(logs(out).slice(-5)));
    assert.match(line.text, /w_done is written by sc_w \(assist_var_m1\.esp\): waits on .*alive_count\(\) > 0/);
  });

  it("a writer thread whose bundle is not active is called held back, and the trigger kind makes it active", async () => {
    const { assist } = assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "5", D1_AH_SCRIPTS_ASSIST_KINDS: "trigger" });
    const s = await started("assist_var", assist);
    const bundle = 0xabc;
    holdBack(s, "sc_w", bundle);
    s.handle({ bundles: [0x1badcafe], type: "active_bundles" });
    assert.ok(!s.activeBundles.has(bundle));
    const out = run(s, 30);
    const line = assistLines(out).find((m) => /w_done/.test(m.text));
    assert.ok(line, JSON.stringify(logs(out).slice(-5)));
    assert.match(line.text, /\[trigger=bundle abc active: the client never entered/);
    assert.ok(s.activeBundles.has(bundle));
    s.handle({ bundles: [0x1badcafe], type: "active_bundles" });
    assert.ok(s.activeBundles.has(bundle), "a later active_bundles keeps the assist's own");
  });

  it("with the trigger kind left out the held-back writer is only named", async () => {
    const { assist } = assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "5", D1_AH_SCRIPTS_ASSIST_KINDS: "cinematic" });
    const s = await started("assist_var", assist);
    holdBack(s, "sc_w", 0xabc);
    s.handle({ bundles: [0x1badcafe], type: "active_bundles" });
    const out = run(s, 15);
    const line = logs(out).find((m) => /reads nothing assistable/.test(m.text));
    assert.ok(line, JSON.stringify(logs(out).slice(-5)));
    assert.match(
      line.text,
      /w_done is written by sc_w \(assist_var_m1\.esp\): held back, bundle abc is not in active_bundles \(1 active\)/
    );
    assert.equal(assistLines(out).length, 0);
  });
});

describe("assist: a released squad count stays true afterwards", { skip }, () => {
  it("sleep_until(alive_count() == 0), sleep(2), then an `if` re-check moves on", async () => {
    const s = await started("assist_recheck", seconds5());
    const out = run(s, 40);
    const lines = assistLines(out);
    assert.equal(lines.length, 1, JSON.stringify(logs(out).slice(-6)));
    assert.match(lines[0].text, /squad=true\/0/);
    assert.ok(placed(out).length >= 2, "the wave and the squad after it were both placed");
    assert.equal(s.assistList().length, 1);
  });
});

describe("assist: a squad placed again is a new wave", { skip }, () => {
  it("the second placement is alive again and gets its own assist", async () => {
    const s = await started("assist_rewave", seconds5());
    const out = run(s, 60);
    const lines = assistLines(out);
    assert.equal(lines.length, 2, JSON.stringify(logs(out).slice(-6)));
    assert.ok(lines.every((l) => /sidecar state: .* reported dead/.test(l.text)), lines.map((l) => l.text).join("; "));
    assert.ok(lines[1].text.includes("sq_wave.alive_count() == 0"));
    assert.ok(s.assistList()[1].t > s.assistList()[0].t + 5, "the second wave waited its own SECONDS");
    assert.ok(placed(out).length >= 3);
  });
});

describe("classifyRead: listeners and squad members", () => {
  const types = { Actor: 11, Health: 12, Object: 1, Cinematic: 2, PlayerMonitor: 3 };
  const at = (path, over = {}) => ({ path, row: undefined, types, ...over });
  it("an unwatched listener field with a handle (import_only_bind) counts interactions", () => {
    const r = classifyRead(at("pf_objective_button_a._incident_listener", { handle: "0x1234" }), "get_count");
    assert.deepEqual(r, { count: true, kind: "interactable" });
    assert.equal(classifyRead(at("some_counter", { handle: "x" }), "get_count"), undefined, "not a listener field name");
    assert.equal(classifyRead(at("il_vex_block", { handle: "x" }), "get_count")?.kind, "interactable");
    assert.equal(classifyRead(at("kil_cyclops", { handle: "x" }), "get_count"), undefined, "a kill listener name");
  });
  it("a listener with no handle, or armed by a kill bind, is not the interactable fallback", () => {
    assert.equal(classifyRead(at("po._incident_listener"), "get_count"), undefined);
    const kill = at("po._incident_listener", { handle: undefined, incident: { watch: { squads: new Set([1]) } } });
    assert.deepEqual(classifyRead(kill, "get_count"), { count: true, kind: "squad" });
    const interaction = at("po._incident_listener", { handle: "h", incident: { watch: { count: 0 } } });
    assert.deepEqual(classifyRead(interaction, "get_count"), { count: true, kind: "interactable" });
  });
  it("is_alive and get_health_fraction are squad reads on a named member only", () => {
    const member = at("boss", { row: { typeId: 11 } });
    assert.deepEqual(classifyRead(member, "is_alive"), { count: false, kind: "squad" });
    assert.deepEqual(classifyRead(member, "get_health_fraction"), { count: "fraction", kind: "squad" });
    const chest = at("chest", { row: { typeId: 1 } });
    assert.equal(classifyRead(chest, "is_alive"), undefined, "a world object's is_alive is not assisted");
    assert.equal(classifyRead(chest, "get_health_fraction"), undefined);
  });
});

describe("assist: held-back activation is narrow", { skip }, () => {
  const extra = {
    path: "es/testland/assist_other/assist_other_m1.esp",
    text: `squad sq_x
${common}
script main():
    pass

@startup()
script sc_other():
    w_done = 1
`,
  };
  async function withOther(kinds) {
    const bs = await loadBullshcript();
    const { assist } = assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "5", D1_AH_SCRIPTS_ASSIST_KINDS: kinds });
    const s = await ActivitySession.create({
      activity: "assist_var",
      assist,
      bs,
      emit: () => undefined,
      incidents: new IncidentTable(),
      scripts: new ScriptSet(bs.api, [...FILES, extra]),
    });
    s.handle({ type: "start" });
    s.handle({ key: "7", type: "player_spawned" });
    // an unrelated thread of another bundle is held back, and so is the real writer's
    const snapshot = s.runtime.debugSnapshot.bind(s.runtime);
    s.runtime.debugSnapshot = () => {
      const snap = snapshot();
      return {
        ...snap,
        threads: [
          ...snap.threads,
          { bundle: "def", name: "sc_other", state: "ready", waitingOn: undefined },
        ],
      };
    };
    s.handle({ bundles: [0x1badcafe], type: "active_bundles" });
    return s;
  }

  it("a same-named local in an unrelated held-back bundle is not a writer and is not activated", async () => {
    const s = await withOther("trigger");
    const out = run(s, 15);
    assert.ok(!s.activeBundles.has(0xdef), "the unrelated bundle stays inactive");
    assert.ok(!logs(out).some((m) => /sc_other/.test(m.text)), JSON.stringify(logs(out).slice(-4)));
  });

  it("a blind wait that is not a pure variable read does not activate anything", async () => {
    const s = await withOther("trigger");
    s.assist.writerStates = () => [{ threads: [{ held: 0xdef, text: "x" }], variable: "w_done" }];
    const gate = { describe: () => "w_done and not other.is_alive()" };
    assert.equal(s.assist.activateHeldBack({ name: "main" }, gate, { calls: new Set(), fn: undefined }, 9), false);
    const gate2 = { describe: () => "w_done" };
    assert.equal(s.assist.activateHeldBack({ name: "main" }, gate2, { calls: new Set(["x:is_alive"]) }, 9), false);
    assert.ok(!s.activeBundles.has(0xdef));
  });

  it("a host event_stop of a bundle the assist activated drops it from the kept set", async () => {
    const s = await withOther("trigger");
    const bundle = s.bundles[0].bundle;
    s.assist.extraBundles.add(bundle);
    s.handle({ bundle, event_id: 1, type: "event_stop" });
    assert.ok(!s.assist.extraBundles.has(bundle));
    s.handle({ bundles: [0x1badcafe], type: "active_bundles" });
    assert.ok(!s.activeBundles.has(bundle));
  });
});
