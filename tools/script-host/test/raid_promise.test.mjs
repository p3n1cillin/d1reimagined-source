// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The project's own Wrath of the Machine script (ps4/scripts/56578/raid_promise):
// it compiles on its own, its bundle and region names are the ones the content's
// hashes are the FNV-1 of, and, against the private content export, it runs
// offline from phase 0 to activity_complete through the ten phases in order with
// the lab assist releasing the player-only waits. The compile test needs only
// BullShcript; the replay skips without D1_BUNDLES_DIR (the content export),
// saying so.
//
// The world's binder (bundle "raid_common") is not in the folder: the script
// host writes it in memory from the content's rows (synthesiseLifetimeBinders).
// Offline: no emulator, no client, no player. Nothing here says the raid works
// in game.

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { findBullshcript, loadBullshcript } from "../src/bullshcript.mjs";
import { IncidentTable } from "../src/incidents.mjs";
import { ScriptSet, scriptsDirFromEnv, synthesiseLifetimeBinders } from "../src/scripts.mjs";
import { ActivitySession, bundlesPathFor, readBundlesFile } from "../src/session.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const FOLDER = resolve(HERE, "../../../ps4/scripts/56578/raid_promise");

// The phase rows in the order the raid plays them (the order between the four
// chains is ours: the data does not give it).
const PHASES = [
  "foundry_phase",
  "nest_phase",
  "nest_boss_phase",
  "nest_exit_phase",
  "horizon_cinematic_phase",
  "horizon_phase",
  "horizon_trench_phase",
  "guard_caves_phase",
  "guard_phase",
  "guard_boss_phase",
];

// The bundles and the group ids the content gives them (FNV-1 of the name).
const BUNDLES = {
  raid_promise: 0x2abaeb83,
  raid_promise_foundry: 0x9248431d,
  raid_promise_nest_boss: 0x9d51e118,
  raid_promise_horizon: 0x89ee93a7,
  raid_promise_guard: 0xc51f1499,
  raid_promise_guard_boss: 0x3b251237,
  raid_common: 0x24c67333,
};

// The regions the phases name and the slice sets whose region hash they are.
const REGIONS = { z_foundry: 168, z_nest: 192, z_horizon: 184, z_guard: 176 };
// A phase to the encounter bundle it runs, where it has one.
const PHASE_BUNDLE = {
  foundry_phase: "raid_promise_foundry",
  nest_boss_phase: "raid_promise_nest_boss",
  horizon_cinematic_phase: "raid_promise_horizon",
  horizon_phase: "raid_promise_horizon",
  guard_phase: "raid_promise_guard",
  guard_boss_phase: "raid_promise_guard_boss",
};

const ASSIST_SECONDS = 20;
const LIMIT_SECONDS = 7200; // ours: a generous replay budget in script seconds, not a game value

const skipCompile = findBullshcript() ? false : "no built BullShcript checkout (set D1_BULLSHCRIPT_DIR)";
const bundlesFile = bundlesPathFor("raid_promise");
const skipReplay = skipCompile
  ? skipCompile
  : !bundlesFile
    ? "D1_BUNDLES_DIR is not set to the content export folder holding raid_promise.json"
    : false;
if (skipReplay) {
  console.log(`# raid_promise replay skipped: ${skipReplay}`);
}

function sourceFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(path));
    else if (/\.(es|esp|esu|bs)$/.test(entry.name)) out.push(path);
  }
  return out;
}

describe("the Wrath of the Machine script folder", () => {
  it("carries the licence header in every script", () => {
    const files = sourceFiles(FOLDER);
    assert.ok(files.length >= 25, "the folder has its scripts"); // ours: a floor just under the folder's script count
    for (const path of files) {
      const head = readFileSync(path, "utf8").split("\n", 2);
      assert.match(head[0], /^# SPDX-FileCopyrightText: /, path);
      assert.equal(head[1], "# SPDX-License-Identifier: GPL-2.0-or-later", path);
    }
  });

  it("carries no binder file: the world group is written from the rows", () => {
    assert.deepEqual(
      sourceFiles(FOLDER).filter((p) => /\.bs$/.test(p) || /raid_common/.test(p)),
      []
    );
  });

  it("is what D1_SCRIPTS_DIR_FOR=raid_promise=<folder> names", () => {
    assert.equal(scriptsDirFromEnv({ D1_SCRIPTS_DIR_FOR: `raid_promise=${FOLDER}` }, "raid_promise"), FOLDER);
    assert.ok(existsSync(join(FOLDER, "es/raid_promise/raid_promise.es")));
  });

  it("compiles with no errors and starts activity raid_promise with ten phases in order", { skip: skipCompile }, async () => {
    const bs = await loadBullshcript();
    const scripts = ScriptSet.fromDir(bs.api, FOLDER);
    const activity = scripts.activity("raid_promise");
    assert.ok(activity, "a script starts raid_promise");
    assert.deepEqual(activity.phases.map((p) => p.name), PHASES);
    assert.equal(activity.missions.length, 10);
    const errors = [...scripts.errorsByPath].flatMap(([path, list]) => list.map((e) => `${path}:${e}`));
    assert.deepEqual(errors, []);
    for (const [name, group] of Object.entries(BUNDLES)) {
      assert.equal(bs.api.fnv1(name) >>> 0, group, `${name} is fnv1 of its bundle's group id`);
    }
  });
});

describe("the Wrath of the Machine replay on the content export", { skip: skipReplay }, () => {
  it("names regions and bundles the content has", async () => {
    const bs = await loadBullshcript();
    const content = readBundlesFile(bundlesFile);
    const scripts = ScriptSet.fromDir(bs.api, FOLDER);
    const phases = scripts.activity("raid_promise").phases;
    const sliceOf = (region) => {
      const hash = typeof region === "string" && /^0x/i.test(region) ? Number(region) >>> 0 : bs.api.fnv1(region) >>> 0;
      return content.slices.find((s) => s.region_hash >>> 0 === hash);
    };
    for (const phase of phases) {
      const slice = sliceOf(phase.slice);
      assert.ok(slice, `${phase.name}: region ${phase.slice} is a slice set's region hash`);
      if (REGIONS[phase.slice] !== undefined) {
        assert.equal(slice.slice_set, REGIONS[phase.slice], `${phase.slice} is slice set ${REGIONS[phase.slice]}`);
      }
      const bundle = PHASE_BUNDLE[phase.name];
      if (bundle) {
        assert.ok(
          slice.bundles.some((b) => b >>> 0 === BUNDLES[bundle]),
          `${phase.name}: ${bundle} loads in slice set ${slice.slice_set}`
        );
      }
    }
  });

  it("runs from phase 0 to activity_complete through the ten phases in order, every assist logged", async () => {
    const bs = await loadBullshcript();
    const bundles = readBundlesFile(bundlesFile);
    const synth = synthesiseLifetimeBinders(ScriptSet.fromDir(bs.api, FOLDER), bundles);
    assert.deepEqual(synth.notes, ["synthesised a lifetime binder for bundle 0x24c67333"], "only the world's group needs one");
    const scripts = synth.scripts;
    const session = await ActivitySession.create({
      activity: "raid_promise",
      assist: { kinds: new Set(["squad", "trigger", "interactable", "cinematic", "ready"]), seconds: ASSIST_SECONDS },
      bs,
      bundles,
      emit: () => undefined,
      incidents: IncidentTable.load(),
      phaseIndex: 0,
      scripts,
    });
    const loaded = session.loaded();
    assert.equal(loaded.stand_in, false, "on the content's own rows");
    assert.deepEqual(loaded.compile_errors, []);

    const messages = [];
    const take = (out) => messages.push(...out);
    take(session.handle({ type: "start" }));
    take(session.handle({ key: "0", type: "player_spawned" }));
    const ready = messages.find((m) => m.type === "ready");
    assert.deepEqual(ready.unresolved, [], "every member binds to a row of the content");

    let completeAt;
    const phaseAt = [];
    for (let tick = 1; tick <= LIMIT_SECONDS * session.tickHz; tick++) {
      const out = session.handle({ now: tick, type: "tick" });
      take(out);
      for (const m of out) if (m.type === "phase") phaseAt.push([m.name, session.runtime.now]);
      if (completeAt === undefined && out.some((m) => m.type === "activity_complete")) {
        completeAt = session.runtime.now;
      }
      if (messages.some((m) => m.type === "ended")) break;
    }
    if (process.env.D1_REPLAY_TIMES) {
      console.log(`# raid_promise phases at ${JSON.stringify(phaseAt)} complete at ${completeAt}`);
      for (const m of messages.filter((x) => x.type === "log" && /ASSIST|blocked|nothing it depends/.test(x.text))) console.log(`# ${m.text}`);
    }

    assert.deepEqual(
      messages.filter((m) => m.type === "phase").map((m) => m.name),
      PHASES,
      "the ten phases, once each, in order"
    );
    assert.ok(completeAt !== undefined, "activity_complete");
    assert.ok(completeAt <= LIMIT_SECONDS, `activity_complete within ${LIMIT_SECONDS} script seconds (at ${completeAt})`);
    assert.ok(messages.some((m) => m.type === "ended"), "the lifetime ends the game");

    const logs = messages.filter((m) => m.type === "log").map((m) => m.text);
    assert.deepEqual(logs.filter((t) => /thread \S+ failed|is not a row/.test(t)), [], "no script thread failed and no member is an inert handle");
    const assists = session.assistList();
    assert.ok(assists.length > 0, "the lab assist released the player-only waits");
    assert.equal(
      logs.filter((t) => t.includes("ASSIST (lab, synthetic)")).length,
      assists.length,
      "every assist is logged"
    );
  });
});
