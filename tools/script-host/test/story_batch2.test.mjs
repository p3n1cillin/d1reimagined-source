// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The project's own scripts for four story missions without a restored one, Siege of the Warmind
// (ps4/scripts/56578/act_cosmo_m6_rasputin), The Wakening (act_moon_m7_selection), The Dreadnaught (mission_touchdown) and
// The Promethean Code (mission_turing): each compiles on its own, its bundle names are the ones the content's group ids are
// the FNV-1 of, and, against the private content export, it runs offline from phase 0 to activity_complete with the lab
// assist releasing the player-only waits, through the phases in the order the live capture (Xbox 360, build 51539, one run
// each) shows, from the start slice the capture shows. The compile tests need only BullShcript; the replays skip without
// D1_BUNDLES_DIR (the content export), saying so. Modelled on story_oryx_archive.test.mjs.
//
// The world's binder (the world group, 0x4786c0e0) is not in the folders: the script host writes it in memory from
// the content's rows (synthesiseLifetimeBinders).
// Offline: no emulator, no client, no player. Nothing here says a mission works in game.

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { findBullshcript, loadBullshcript } from "../src/bullshcript.mjs";
import { IncidentTable } from "../src/incidents.mjs";
import { ScriptSet, scriptsDirFromEnv, synthesiseLifetimeBinders } from "../src/scripts.mjs";
import { ActivitySession, bundlesPathFor, readBundlesFile } from "../src/session.mjs";
import { NATIVE_ROW_TYPE, STAND_IN_ROW_TYPE, types56578 } from "../src/types56578.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPTS = resolve(HERE, "../../../ps4/scripts/56578");

// For each mission: its world, the bundle that holds its phase rows, the phase rows in the order the mission plays them
// with the region each plays in (a public slice whose name was not found is its region hash), the objectives each phase
// announces in order (capture), the encounter bundles (the file name of each is its bundle name) and the slice sets the
// region names must be. Phases the capture never shows are not declared (the Wakening's accelerator phase).
const P = "phase_touchdown_";
const STRIKES = [
  {
    world: "act_cosmo_m6_rasputin",
    binder: 0x4786c0e0,
    title: "Siege of the Warmind",
    phaseBundle: "act_cosmo_m6_rasputin",
    start: ["0x6AA103C6", "phase_rasputin_vendor_main"],
    startSlice: 48,
    phases: [
      ["phase_rasputin_vendor_main", "0x6AA103C6"],
      ["phase_rasputin_intro", "0xB909C7B2"],
      ["phase_rasputin_boss", "rasputin"],
      ["phase_rasputin_final", "rasputin"],
    ],
    objectives: ["phase_rasputin_vendor_main.sp_objective_goto", "phase_rasputin_intro.sp_objective_goto_terminal", "phase_rasputin_boss.sp_objective_kill"],
    encounters: { enc_rasputin_m6_hall: 0x698062d6, enc_rasputin_m6: 0x60aa1f18, bundle_51f665ba: 0x51f665ba, bundle_6071a5f0: 0x6071a5f0 },
    regions: { "0x6AA103C6": 48, "0xB909C7B2": 144, rasputin: 136 },
    minMembers: 15,
  },
  {
    world: "act_moon_m7_selection",
    binder: 0x4786c0e0,
    title: "The Wakening",
    phaseBundle: "act_moon_m7_selection",
    start: ["accelerator", "moon_m7_phase_launchtubes"],
    startSlice: 8,
    phases: [
      ["moon_m7_phase_launchtubes", "accelerator"],
      ["moon_m7_phase_selection", "selection"],
      ["moon_m7_phase_selection_hall", "selection"],
      ["moon_m7_phase_selection_boss", "selection"],
      ["moon_m7_phase_selection_final", "selection"],
    ],
    objectives: ["moon_m7_phase_launchtubes.sp_objective_goto", "moon_m7_phase_selection.sp_objective_goto", "moon_m7_phase_selection_hall.sp_objective_goto", "moon_m7_phase_selection_boss.sp_objective_kill"],
    encounters: { enc_selection_m7: 0x1bf75a33, enc_strength_m7: 0x7da1d57c },
    regions: { accelerator: 8, selection: 80 },
    minMembers: 15,
  },
  {
    world: "mission_touchdown",
    binder: 0x4786c0e0,
    title: "The Dreadnaught",
    phaseBundle: "mission_touchdown",
    start: ["shroud", `${P}cinematic_landing`],
    startSlice: 129,
    phases: [
      [`${P}cinematic_landing`, "shroud"],
      [`${P}infiltrate_shroud`, "shroud"],
      [`${P}disable_core`, "core"],
      [`${P}goto_breech`, "breech"],
      [`${P}secure_breech`, "breech"],
      [`${P}outro`, "breech"],
    ],
    objectives: [
      `${P}infiltrate_shroud.goto_core`, `${P}infiltrate_shroud.find_path`, `${P}infiltrate_shroud.goto_core`, `${P}infiltrate_shroud.goto_core_fallback`,
      `${P}disable_core.goto_core`, `${P}disable_core.goto_core_fallback`, `${P}disable_core.disable_shroud`,
      `${P}goto_breech.investigate_cabal`, `${P}goto_breech.deploy_link`, `${P}secure_breech.eliminate_cabal`,
    ],
    encounters: { bundle_9405a5b0: 0x9405a5b0, bundle_9e35e180: 0x9e35e180, bundle_45de78dc: 0x45de78dc, bundle_9e7d3c02: 0x9e7d3c02, bundle_0c6ea3a4: 0x0c6ea3a4 },
    regions: { shroud: 129, core: 72, breech: 8 },
    minMembers: 15,
  },
  {
    world: "mission_turing",
    binder: 0x4786c0e0,
    title: "The Promethean Code",
    phaseBundle: "mission_turing",
    start: ["0xE9D33EDC", "goto_rasputin_phase"],
    startSlice: 88,
    phases: [
      ["goto_rasputin_phase", "0xE9D33EDC"],
      ["goto_mind_a_phase", "mind_a"],
      ["chase_echo_mind_a_phase", "mind_a"],
      ["chase_echo_checkpoint_mind_a_phase", "mind_a"],
      ["clear_taken_mind_a_phase", "mind_a"],
      ["open_door_mind_a_phase", "mind_a"],
    ],
    objectives: ["goto_rasputin_phase.goto_rasputin_vendor", "goto_mind_a_phase.goto_mind_a", "chase_echo_mind_a_phase.goto_checkpoint", "chase_echo_checkpoint_mind_a_phase.goto_door_charge", "clear_taken_mind_a_phase.clear_taken", "open_door_mind_a_phase.goto_elevator"],
    encounters: { bundle_a21381dc: 0xa21381dc, bundle_d6312be4: 0xd6312be4, bundle_8c776dc2: 0x8c776dc2, bundle_5e50029c: 0x5e50029c },
    regions: { "0xE9D33EDC": 88, rasputin: 136, mind_a: 128 },
    minMembers: 15,
  },
];

const ASSIST_SECONDS = 20; // this test's replay value: the lab assist's delay used in these offline replays, ours
const LIMIT_SECONDS = 7200; // ours: a generous replay budget in script seconds

const skipCompile = findBullshcript() ? false : "no built BullShcript checkout (set D1_BULLSHCRIPT_DIR)";

function sourceFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(path));
    else if (/\.(es|esp|esu|bs)$/.test(entry.name)) out.push(path);
  }
  return out;
}

// Every row-typed member the folder declares, with the names the host looks them up
// by (a phase's members under the phase row's name, a class instance's under its
// own name, an array element as name[i]), must be a row of its bundle with the row
// type of its native type. The replay's own check (unresolved bindings) only sees
// the members a run touches.
function declaredMembersProblems(bs, scripts, activity, content, phaseBundle) {
  const types = types56578(bs.api.ActivityBundleItemType);
  const byGroup = new Map(content.bundles.map((b) => [b.bundle >>> 0, b]));
  const classByName = new Map();
  for (const f of scripts.files) {
    const decl = scripts.schemaOf(f.path);
    if (decl?.name) classByName.set(decl.name, f.path);
  }
  const problems = [];
  let checked = 0;
  const expand = (path, prefix, rows, where) => {
    for (const m of scripts.schemaOf(path).members ?? []) {
      if (["method", "thread", "int", "bool", "real", "handle"].includes(m.kind)) continue;
      const arr = /^static_array<\s*(\w+)\s*,\s*(\d+)\s*>$/.exec(m.type);
      const type = arr ? arr[1] : m.type;
      for (let i = 0; i < (arr ? Number(arr[2]) : 1); i++) {
        const name = `${prefix}${m.name}${arr ? `[${i}]` : ""}`;
        if (classByName.has(type)) {
          expand(classByName.get(type), `${name}.`, rows, where);
          continue;
        }
        // an interactable (or device, capturable) is a host-side handle bound to an object row by the script
        if (STAND_IN_ROW_TYPE[type]) continue;
        // an activity flag is on the players, bound by identifier: no row
        if (type === "activity_flag") continue;
        const want = NATIVE_ROW_TYPE[type] ? types[NATIVE_ROW_TYPE[type]] : undefined;
        if (want === undefined) {
          problems.push(`${where}: ${name} has the type ${type}, which has no row type`);
          continue;
        }
        checked += 1;
        const row = rows.get(name);
        if (!row) problems.push(`${where}: ${name} (${type}) is not a row`);
        else if (row.typeId !== want) problems.push(`${where}: ${name} is a ${type} but the row's type is ${row.typeId}`);
      }
    }
  };
  const root = byGroup.get(bs.api.fnv1(phaseBundle) >>> 0);
  const rootRows = new Map(root.rows.map((r) => [r.name, r]));
  for (const m of scripts.schemaOf(activity.root).members.filter((x) => x.kind === "class_instance")) {
    expand(classByName.get(m.type), `${m.name}.`, rootRows, `phase ${m.name}`);
  }
  for (const f of scripts.files) {
    const decl = scripts.schemaOf(f.path);
    if (decl?.activityBundleName === undefined || f.path === activity.root) continue;
    const bundle = byGroup.get(decl.activityBundleName >>> 0);
    if (!bundle) {
      problems.push(`${f.path}: its bundle is not in the content`);
      continue;
    }
    expand(f.path, "", new Map(bundle.rows.map((r) => [r.name, r])), f.path.split("/").pop());
  }
  return { checked, problems };
}

for (const strike of STRIKES) {
  const { world } = strike;
  const FOLDER = join(SCRIPTS, world);
  const bundlesFile = bundlesPathFor(world);
  const skipReplay = skipCompile
    ? skipCompile
    : !bundlesFile
      ? `D1_BUNDLES_DIR is not set to the content export folder holding ${world}.json`
      : false;
  if (skipReplay) {
    console.log(`# ${world} replay skipped: ${skipReplay}`);
  }

  describe(`${strike.title} script folder (${world})`, () => {
    it("carries the licence header in every script", () => {
      const files = sourceFiles(FOLDER);
      assert.ok(files.length >= 6, "the folder has its scripts");
      for (const path of files) {
        const head = readFileSync(path, "utf8").split("\n", 2);
        assert.match(head[0], /^# SPDX-FileCopyrightText: /, path);
        assert.equal(head[1], "# SPDX-License-Identifier: GPL-2.0-or-later", path);
      }
    });

    it(`is what D1_SCRIPTS_DIR_FOR=${world}=<folder> names`, () => {
      assert.equal(scriptsDirFromEnv({ D1_SCRIPTS_DIR_FOR: `${world}=${FOLDER}` }, world), FOLDER);
      assert.ok(existsSync(join(FOLDER, `es/${world}/${world}.es`)));
    });

    it(`compiles with no errors and starts activity ${world} with its phases in order`, { skip: skipCompile }, async () => {
      const bs = await loadBullshcript();
      const scripts = ScriptSet.fromDir(bs.api, FOLDER);
      const activity = scripts.activity(world);
      assert.ok(activity, `a script starts ${world}`);
      assert.deepEqual(activity.phases.map((p) => [p.name, p.slice]), strike.phases);
      assert.equal(activity.start.startSlice, strike.start[0], "the mission starts in the region the capture shows");
      assert.equal(activity.missions.length, strike.phases.length);
      // the objectives each phase runs, in the order the capture shows them: the announce() calls of the phase files, in file order
      const announced = [];
      strike.phases.forEach(([phase], i) => {
        const text = readFileSync(join(FOLDER, `es/${world}/${world}/${world}_mission${i + 1}.esp`), "utf8");
        for (const m of text.matchAll(/^\s+(\w+)\.announce\(\)$/gm)) announced.push(`${phase}.${m[1]}`);
      });
      assert.deepEqual(announced, strike.objectives, "the objectives, in the capture's order");
      const errors = [...scripts.errorsByPath].flatMap(([path, list]) => list.map((e) => `${path}:${e}`));
      assert.deepEqual(errors, []);
      for (const [name, group] of Object.entries(strike.encounters)) {
        // a bundle no name was found for is a file named for its group id and its script names the id in hex
        if (name.startsWith("bundle_")) {
          assert.equal(name, `bundle_${group.toString(16).padStart(8, "0")}`, "the file is named for the group id");
          const text = readFileSync(join(FOLDER, `es/${world}/${world}/${name}.es`), "utf8");
          assert.ok(text.split(/\r?\n/).includes(`@activity_bundle(0x${group.toString(16).padStart(8, "0")})`), "the script names its bundle by the group id");
        } else assert.equal(bs.api.fnv1(name) >>> 0, group, `${name} is fnv1 of its bundle's group id`);
        assert.ok(existsSync(join(FOLDER, `es/${world}/${world}/${name}.es`)), `${name}.es is the encounter's script`);
      }
    });
  });

  describe(`the replay of ${strike.title} on the content export`, { skip: skipReplay }, () => {
    it("binds every declared member to a row of its bundle, with the row's type", async () => {
      const bs = await loadBullshcript();
      const scripts = ScriptSet.fromDir(bs.api, FOLDER);
      const { checked, problems } = declaredMembersProblems(bs, scripts, scripts.activity(world), readBundlesFile(bundlesFile), strike.phaseBundle);
      console.log(`# ${world}: ${checked} declared members checked against their rows`);
      assert.ok(checked > strike.minMembers, `the folder declares many members (${checked})`);
      assert.deepEqual(problems, []);
    });

    it(`runs from phase 0 to activity_complete through the ${strike.phases.length} phases in order, every assist logged`, async () => {
      const bs = await loadBullshcript();
      const bundles = readBundlesFile(bundlesFile);
      const hashOf = new Map((bundles.slices ?? []).map((s) => [s.region_hash >>> 0, s.slice_set]));
      for (const [name, set] of Object.entries(strike.regions)) {
        const hash = /^0x/i.test(name) ? Number(name) >>> 0 : bs.api.fnv1(name) >>> 0; // a public slice set whose name was not found is its region hash
        assert.equal(hashOf.get(hash), set, `${name} is the region of slice set ${set}`);
      }
      const startRegion = /^0x/i.test(strike.start[0]) ? Number(strike.start[0]) >>> 0 : bs.api.fnv1(strike.start[0]) >>> 0;
      assert.equal(hashOf.get(startRegion), strike.startSlice, "the start region is the capture's start slice");
      const synth = synthesiseLifetimeBinders(ScriptSet.fromDir(bs.api, FOLDER), bundles);
      assert.deepEqual(synth.notes, [`synthesised a lifetime binder for bundle 0x${strike.binder.toString(16)}`], "only the world's group needs one");
      const session = await ActivitySession.create({
        activity: world,
        assist: { kinds: new Set(["squad", "trigger", "interactable", "cinematic", "ready"]), seconds: ASSIST_SECONDS },
        bs,
        bundles,
        emit: () => undefined,
        incidents: IncidentTable.load(),
        phaseIndex: 0,
        scripts: synth.scripts,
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
        for (const m of out) if (m.type === "phase") phaseAt.push(`${m.name} ${Math.round(session.runtime.now)}`);
        if (completeAt === undefined && out.some((m) => m.type === "activity_complete")) {
          completeAt = session.runtime.now;
        }
        if (messages.some((m) => m.type === "ended")) break;
      }

      assert.deepEqual(
        messages.filter((m) => m.type === "phase").map((m) => m.name),
        strike.phases.map(([name]) => name),
        "the phases, once each, in order"
      );
      assert.ok(completeAt !== undefined, "activity_complete");
      assert.ok(completeAt <= LIMIT_SECONDS, `activity_complete within ${LIMIT_SECONDS} script seconds (at ${completeAt})`);
      assert.ok(messages.some((m) => m.type === "ended"), "the lifetime ends the game");
      console.log(`# ${world}: phases began at (script s) ${phaseAt.join(", ")}; activity_complete at ${Math.round(completeAt)} s, ${session.assistList().length} assists`);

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
}

// The Promethean Code places the Rasputin hall's squads from its own bundle's startup thread and never places the vendor's (they run once
// the bundle's slice is loaded: 144 and 136 in the capture), not from the phases at the start. Source text only: offline.
describe("The Promethean Code places its squads when their slice is loaded", () => {
  const dir = join(SCRIPTS, "mission_turing/es/mission_turing/mission_turing");
  const read = (name) => readFileSync(join(dir, name), "utf8").replace(/\r/g, "");
  const code = (text) => text.split("\n").filter((l) => !l.startsWith("#")).join("\n");

  it("the phases no longer place the vendor or the hall", () => {
    for (const name of ["mission_turing_mission1.esp", "mission_turing_mission2.esp"]) {
      const text = code(read(name));
      assert.doesNotMatch(text, /place_vendor|place_snipers|bundle_a21381dc|bundle_d6312be4/, name);
    }
  });

  it("the vendor bundle places nothing (the capture serves its two squads at the slice 144 load and never spawns them)", () => {
    const text = code(read("bundle_a21381dc.es"));
    assert.doesNotMatch(text, /@startup|place_vendor|sq_rasputin_vendor|sq_fotc_repairing/);
    assert.match(text, /^@activity_bundle\(0xa21381dc\)$/m);
  });

  it("the hall bundle places the six squads the capture spawns, then thrall 02 and 03, and never the front sniper", () => {
    const text = code(read("bundle_d6312be4.es"));
    const thread = text.slice(text.indexOf("@startup()"));
    const placed = [...thread.matchAll(/place_squads\(\[([^\]]*)\]/g)].map((m) => m[1].split(", "));
    assert.deepEqual(placed, [
      ["sniper_mid_squad", "sniper_stairs_squad", "sniper_back_squad", "mid_anchor_squad", "back_anchor_squad", "thrall_squad01"],
      ["thrall_squad02"],
      ["thrall_squad03"],
    ]);
    assert.match(thread, /^script ss_place_hall\(\):\n    sleep\(7\)/m);
    assert.doesNotMatch(text, /sniper_front_squad/);
  });
});
