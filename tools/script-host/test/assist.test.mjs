// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The lab assist (D1_AH_SCRIPTS_ASSIST) on a small made-up script project: each
// assisted kind released after N seconds with its log line, nothing released with
// the knob off, the KINDS filter, and timers never touched. Skips when no built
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

// One mission per kind; each main waits on a condition only a player can change, then
// says so with a nav-free marker: a squad placed, so the test can see it ran on.
const MISSIONS = {
  assist_squad: `squad sq_a
squad sq_after

script init():
    pass

script complete():
    pass

script main():
    sleep_until(sq_a.alive_count() > 0)
    sq_after.place()
    sleep_until(sq_after.alive_count() == 0)
    sq_after.respawn()
`,
  assist_trigger: `player_trigger pt_a
squad sq_after

script init():
    pass

script complete():
    pass

script main():
    pt_a.enable()
    sleep_until(pt_a.is_triggered())
    sq_after.place()
`,
  assist_cine: `test_cutscene cut_a
squad sq_after

script init():
    pass

script complete():
    pass

script main():
    cut_a.play()
    sleep_until(cut_a.done())
    sq_after.place()
`,
  assist_timer: `squad sq_after

script init():
    pass

script complete():
    pass

script main():
    sleep(5)
    sq_after.place()
`,
  assist_timeout: `squad sq_a
squad sq_after

script init():
    pass

script complete():
    pass

script main():
    sleep_until_timeout(sq_a.alive_count() > 0, 120)
    sq_after.place()
`,
  assist_unrel: `squad sq_a
squad sq_after

script init():
    pass

script complete():
    pass

script main():
    sleep_until(sq_a.alive_count() > 0 and sq_a.alive_count() < 0)
    sq_after.place()
`,
  assist_tvo: `trigger_volume_objective tvo_a
squad sq_after

script init():
    pass

script complete():
    pass

script main():
    tvo_a.begin()
    sleep_until(tvo_a.is_complete())
    sq_after.place()
`,
  assist_ready: `squad sq_after

script init():
    pass

script complete():
    pass

script main():
    sleep_until(c_player_script_utilities.all_players_are_ready())
    sq_after.place()
`,
  assist_inter: `object obj_a
interactable ia_a
squad sq_after

script init():
    pass

script complete():
    pass

script main():
    ia_a.import_only_bind(obj_a)
    ia_a.enable_all_players()
    sleep_until(ia_a.is_active())
    sq_after.place()
`,
};

// A made-up objective utility class of the trigger-volume kind: complete when its player trigger fires.
const OBJECTIVE_CLASSES = [
  {
    path: "es/utility_scripts/trigger_volume_objective.esu",
    text: `player_trigger _player_trigger

def is_complete():
    return _player_trigger.is_triggered()

def begin():
    _player_trigger.reset()
`,
  },
];

const FILES = [
  ...SYNTHETIC_FILES,
  ...OBJECTIVE_CLASSES,
  ...Object.entries(MISSIONS).map(([name, body]) => ({
    path: `es/testland/${name}/${name}_m1.esp`,
    text: body,
  })),
  ...Object.keys(MISSIONS).map((name) => ({
    path: `es/testland/${name}/${name}.es`,
    text: header(name),
  })),
];

async function session(activity, assist) {
  const bs = await loadBullshcript();
  return ActivitySession.create({
    activity,
    assist,
    bs,
    emit: () => undefined,
    incidents: new IncidentTable(),
    scripts: new ScriptSet(bs.api, FILES),
  });
}

// Runs `seconds` of script time; returns every message.
function run(s, seconds) {
  const all = [];
  for (let i = 0; i < seconds * 10; i++) all.push(...s.handle({ now: s.ticks + 1, type: "tick" }));
  return all;
}

const placed = (msgs) =>
  msgs
    .filter((m) => m.type === "rows")
    .flatMap((m) => m.changes)
    .filter((c) => c.kind === "squad" && c.state.placedAt !== undefined);
const assistLines = (msgs) => msgs.filter((m) => m.type === "log" && m.text.startsWith("⚠ ASSIST (lab, synthetic):"));

async function started(activity, assist) {
  const s = await session(activity, assist);
  const out = s.handle({ type: "start" });
  s.handle({ key: "7", type: "player_spawned" });
  return { out, s };
}

describe("lab assist on synthetic scripts", { skip }, () => {
  it("knob unset: a squad wait never ends and nothing is logged", async () => {
    const { s } = await started("assist_squad", undefined);
    const out = run(s, 120);
    assert.equal(placed(out).length, 0);
    assert.equal(assistLines(out).length, 0);
    assert.deepEqual(s.assistList(), []);
  });

  it("squad: >0 is released by a count of 1, the next ==0 by 0, each after N s", async () => {
    const { s } = await started("assist_squad", assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "20" }).assist);
    const early = run(s, 15);
    assert.equal(assistLines(early).length, 0, "nothing before N s");
    const out = run(s, 10);
    const lines = assistLines(out);
    assert.equal(lines.length, 1, JSON.stringify(lines));
    assert.match(lines[0].text, /^⚠ ASSIST \(lab, synthetic\): \S+:\S+ .*after (2[0-9])s/);
    assert.ok(placed(out).length > 0, "the script went on after the first wait");
    // the host's sense says the placed squad is alive: the ==0 wait is now a real block
    const squad = placed(out)[0];
    s.handle({ bundle: squad.item.bundle, count: 2, type: "squad_alive", type_index: squad.item.typeIndex });
    const more = run(s, 30);
    assert.equal(assistLines(more).length, 1, "the ==0 wait is released after its own N s");
    const list = s.assistList();
    assert.equal(list.length, 2);
    assert.deepEqual(list.map((a) => a.kinds), [["squad"], ["squad"]]);
    assert.deepEqual(list.map((a) => a.override), ["true/1", "true/0"]);
  });

  it("trigger: is_triggered is released", async () => {
    const { s } = await started("assist_trigger", assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "5" }).assist);
    const out = run(s, 10);
    assert.equal(assistLines(out).length, 1);
    assert.ok(placed(out).length > 0);
    assert.deepEqual(s.assistList()[0].kinds, ["trigger"]);
  });

  it("cinematic: is_done is released", async () => {
    const { s } = await started("assist_cine", assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "5" }).assist);
    const out = run(s, 10);
    assert.equal(assistLines(out).length, 1, JSON.stringify(out.filter((m) => m.type === "log")));
    assert.ok(placed(out).length > 0);
    assert.deepEqual(s.assistList()[0].kinds, ["cinematic"]);
  });

  it("interactable: a use is released", async () => {
    const { s } = await started("assist_inter", assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "5" }).assist);
    const out = run(s, 10);
    assert.equal(assistLines(out).length, 1, JSON.stringify(out.filter((m) => m.type === "log")));
    assert.ok(placed(out).length > 0);
    assert.deepEqual(s.assistList()[0].kinds, ["interactable"]);
  });

  it("KINDS filter: a kind left out stays blocked", async () => {
    const env = { D1_AH_SCRIPTS_ASSIST: "5", D1_AH_SCRIPTS_ASSIST_KINDS: "squad,cinematic" };
    const { assist } = assistFromEnv(env);
    assert.deepEqual([...assist.kinds].sort(), ["cinematic", "squad"]);
    const { s } = await started("assist_trigger", assist);
    const out = run(s, 30);
    assert.equal(assistLines(out).length, 0);
    assert.equal(placed(out).length, 0);
    assert.ok(!out.some((m) => m.type === "log" && /not released/.test(m.text)), "reads no assisted kind: left alone");
  });

  it("sleep_until_timeout is not assisted: the timeout branch comes at 120 s, not the condition at 20 s", async () => {
    const { s } = await started("assist_timeout", assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "20" }).assist);
    const early = run(s, 60);
    assert.equal(placed(early).length, 0, "not released at 20 s");
    assert.equal(assistLines(early).length, 0);
    const late = run(s, 70);
    assert.ok(placed(late).length > 0, "the timeout ends it");
    assert.deepEqual(s.assistList(), []);
  });

  it("a gate no override releases is said once and retried at most every 30 s", async () => {
    const { s } = await started("assist_unrel", assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "5" }).assist);
    let calls = 0;
    const call = s.runtime.vm.call;
    s.runtime.vm.call = (...a) => {
      calls += 1;
      return call.apply(s.runtime.vm, a);
    };
    const out = run(s, 100);
    assert.equal(out.filter((m) => m.type === "log" && /not released/.test(m.text)).length, 1);
    assert.equal(assistLines(out).length, 0);
    assert.ok(calls < 400, `${calls} predicate runs (16 modes every poll would be well over 1000)`);
  });

  it("trigger_volume_objective.is_complete() is the trigger kind: released, and filtered out when trigger is left out", async () => {
    const { s } = await started("assist_tvo", assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "5" }).assist);
    const out = run(s, 10);
    assert.equal(assistLines(out).length, 1, JSON.stringify(out.filter((m) => m.type === "log")));
    assert.ok(placed(out).length > 0);
    assert.deepEqual(s.assistList()[0].kinds, ["trigger"]);
    const env = { D1_AH_SCRIPTS_ASSIST: "5", D1_AH_SCRIPTS_ASSIST_KINDS: "squad" };
    const other = await started("assist_tvo", assistFromEnv(env).assist);
    const blocked = run(other.s, 30);
    assert.equal(placed(blocked).length, 0);
    assert.equal(assistLines(blocked).length, 0);
  });

  it("all_players_are_ready is covered by the ready kind only", async () => {
    // no players message and no spawn: the scripts see no ready player
    const make = async (kinds) => {
      const bs = await loadBullshcript();
      const env = { D1_AH_SCRIPTS_ASSIST: "5", ...(kinds ? { D1_AH_SCRIPTS_ASSIST_KINDS: kinds } : {}) };
      const s = await ActivitySession.create({
        activity: "assist_ready",
        assist: assistFromEnv(env).assist,
        bs,
        emit: () => undefined,
        incidents: new IncidentTable(),
        scripts: new ScriptSet(bs.api, FILES),
      });
      s.handle({ type: "start" });
      return s;
    };
    const on = await make();
    const out = run(on, 10);
    assert.equal(assistLines(out).length, 1, JSON.stringify(out.filter((m) => m.type === "log")));
    assert.deepEqual(on.assistList()[0].kinds, ["ready"]);
    assert.ok(placed(out).length > 0);
    const off = await make("squad,trigger,interactable,cinematic");
    const blocked = run(off, 30);
    assert.equal(assistLines(blocked).length, 0);
    assert.equal(placed(blocked).length, 0);
    const line = blocked.find((m) => m.type === "log" && /reads nothing assistable/.test(m.text));
    assert.ok(line, "says what blocked it");
    assert.match(line.text, /all_players_are_ready/);
  });

  it("an unreleasable gate names the reads it saw", async () => {
    const { s } = await started("assist_unrel", assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "5" }).assist);
    const out = run(s, 20);
    const line = out.find((m) => m.type === "log" && /not released/.test(m.text));
    assert.match(line.text, /reads: .*alive_count/);
  });

  it("never assists a timer: sleep() just elapses", async () => {
    const { s } = await started("assist_timer", assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "1" }).assist);
    const out = run(s, 3);
    assert.equal(placed(out).length, 0, "the 5 s sleep is not cut short");
    assert.equal(assistLines(out).length, 0);
    assert.ok(placed(run(s, 4)).length > 0, "and ends on its own");
    assert.deepEqual(s.assistList(), []);
  });
});

describe("classifyRead", () => {
  const types = { Object: 1, Cinematic: 2, PlayerMonitor: 3 };
  const at = (path) => ({ path, row: undefined, types });
  it("is_complete is the trigger kind only on a trigger_volume_objective", () => {
    assert.equal(classifyRead(at("pike_trigger_volume_objective"), "is_complete")?.kind, "trigger");
    assert.equal(classifyRead(at("kill_tank_generic_objective"), "is_complete"), undefined);
    assert.equal(classifyRead(at("some_objective"), "is_complete"), undefined);
    assert.equal(classifyRead(at("some_objective"), "progress_is_complete"), undefined);
  });
});

describe("assistFromEnv", () => {
  it("is off when empty or unset", () => {
    assert.equal(assistFromEnv({}).assist, undefined);
    assert.equal(assistFromEnv({ D1_AH_SCRIPTS_ASSIST: " " }).assist, undefined);
    assert.deepEqual(assistFromEnv({}).problems, []);
  });
  it("defaults to all five kinds and refuses a bad number or kind", () => {
    const a = assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "20" });
    assert.equal(a.assist.seconds, 20);
    assert.deepEqual([...a.assist.kinds].sort(), ["cinematic", "interactable", "ready", "squad", "trigger"]);
    for (const odd of ["1e3", ".5", "5.", "+5", "0x10", "Infinity"]) {
      assert.equal(assistFromEnv({ D1_AH_SCRIPTS_ASSIST: odd }).assist, undefined, odd);
    }
    const host = assistFromEnv({ D1_SCRIPT_ASSIST_SECONDS: "7", D1_AH_SCRIPTS_ASSIST: "99" });
    assert.equal(host.assist.seconds, 7, "the host's normalised value wins");
    const bad = assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "abc" });
    assert.equal(bad.assist, undefined);
    assert.equal(bad.problems.length, 1);
    const k = assistFromEnv({ D1_AH_SCRIPTS_ASSIST: "5", D1_AH_SCRIPTS_ASSIST_KINDS: "squad, timer" });
    assert.deepEqual([...k.assist.kinds], ["squad"]);
    assert.equal(k.problems.length, 1);
  });
});
