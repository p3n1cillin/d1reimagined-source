// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The project's own scripts for four story missions without a restored one, The World's Grave
// (ps4/scripts/56578/act_moon_m3_lowercitadel), Chamber of Night (act_moon_m5_strength), A Stranger's Call
// (act_venus_m01_engineering) and Eye of a Gate Lord (act_venus_m07_northern_tides): each compiles on its own, its bundle
// names are the ones the content's group ids are the FNV-1 of, and, against the private content export, it runs offline
// from phase 0 to activity_complete with the lab assist releasing the player-only waits, through the phases in the order one
// run of the live capture (Xbox 360, build 51539) shows, from the start slice that run shows. The compile tests need only
// BullShcript; the replays skip without D1_BUNDLES_DIR (the content export), saying so. Modelled on story_batch2.test.mjs.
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
// announces in order (one run of the live capture), the encounter bundles (the file name of each is its bundle name) and
// the slice sets each region name must be (a region hash shared by two slice sets names both). Phases that run never
// shows are placed by inference; the README says which.
const STRIKES = [
  {
    world: "act_moon_m3_lowercitadel",
    binder: 0x4786c0e0,
    title: "The World's Grave",
    phaseBundle: "act_moon_m3_lowercitadel",
    start: ["accelerator", "phase_wisdom"],
    startSlice: 8,
    phases: [
      ["phase_wisdom", "accelerator"],
      ["phase_lowercitadel", "lowercitadel"],
      ["phase_strength", "lowercitadel"],
      ["phase_strength_b", "strength"],
      ["phase_strength_complete", "strength"],
    ],
    objectives: [
      "phase_wisdom.pf_objective_goto", "phase_lowercitadel.pf_obj_ultra_trigger", "phase_lowercitadel.pf_objective_loot",
      "phase_strength.pf_objective_goto", "phase_strength.pf_objective_kill", "phase_strength_b.pf_obj_strength_interact",
      "phase_strength_b.pf_obj_strength_defend",
    ],
    encounters: { enc_wisdom_amb1: 0x61b7ee6b, enc_lowercitadel_amb1: 0x651ac41f, enc_strength_m3: 0x7da1d578 },
    regions: { accelerator: [8], lowercitadel: [40], strength: [88], wisdom: [104] },
    minMembers: 10,
  },
  {
    world: "act_moon_m5_strength",
    binder: 0x4786c0e0,
    title: "Chamber of Night",
    phaseBundle: "act_moon_m5_strength",
    start: ["hellmouth", "phase_2_hellmouth"],
    startSlice: 16,
    phases: [
      ["phase_2_hellmouth", "hellmouth"],
      ["phase_goto_launchtubes", "hellmouth"],
      ["phase_3_launchtubes", "launchtubes"],
      ["phase_cinematic", "launchtubes"],
      ["phase_goto_strength", "launchtubes"],
      ["phase_strength_start", "strength"],
      ["phase_4_strength", "strength"],
      ["phase_strength_complete", "strength"],
    ],
    objectives: [
      "phase_2_hellmouth.obj_m5_multi_interact", "phase_goto_launchtubes.pf_objective_goto", "phase_3_launchtubes.pf_obj_cine_trigger",
      "phase_goto_strength.pf_objective_goto", "phase_strength_start.pf_obj_ritual_trigger", "phase_4_strength.pf_objective_kill",
      "phase_4_strength.pf_gen_obj_jammer", "phase_strength_complete.pf_objective_button_a",
    ],
    encounters: { bundle_43f9e8c3: 0x43f9e8c3, enc_strength_m5: 0x7da1d57e, bundle_d53aaa20: 0xd53aaa20 },
    regions: { hellmouth: [16], launchtubes: [24, 25], strength: [88] },
    minMembers: 10,
  },
  {
    world: "act_venus_m01_engineering",
    binder: 0x4786c0e0,
    title: "A Stranger's Call",
    phaseBundle: "act_venus_m01_engineering",
    start: ["shattered_coast", "phase_shattered_coast_intro"],
    startSlice: 161,
    phases: [
      ["phase_shattered_coast_intro", "shattered_coast"],
      ["phase_shattered_coast_sensors", "0x8E80D8BE"],
      ["phase_entrance_goto", "shattered_coast"],
      ["phase_entrance_vex_conflux", "entrance"],
      ["phase_entrance_resist_vex", "entrance"],
      ["phase_engineering_outro", "entrance"],
    ],
    objectives: [
      "phase_shattered_coast_sensors.pf_sensor01", "phase_shattered_coast_sensors.pf_sensor02", "phase_entrance_goto.pf_enter_academy",
      "phase_entrance_vex_conflux.pf_vex_block", "phase_entrance_vex_conflux.pf_kill_vex", "phase_entrance_resist_vex.pf_resist_vex",
    ],
    encounters: { enc_entrance_m01: 0x288128f1 },
    regions: { shattered_coast: [160, 161], entrance: [64, 65], "0x8E80D8BE": [24] },
    minMembers: 10,
  },
  {
    world: "act_venus_m07_northern_tides",
    binder: 0x4786c0e0,
    title: "Eye of a Gate Lord",
    phaseBundle: "act_venus_m07_northern_tides",
    start: ["0x8E80D8BE", "phase_complex_scan_node"],
    startSlice: 24,
    phases: [
      ["phase_complex_scan_node", "0x8E80D8BE"],
      ["phase_southern_tides_goto", "complex"],
      ["phase_northern_tides_ascend_steps", "southern_tides"],
      ["phase_northern_tides_boss", "northern_tides"],
      ["phase_northern_tides_outro", "northern_tides"],
    ],
    objectives: [
      "phase_complex_scan_node.pf_vex_node01", "phase_southern_tides_goto.pf_goto_northern_tides",
      "phase_northern_tides_ascend_steps.pf_ascend_steps", "phase_northern_tides_boss.pf_summon_gatekeeper",
      "phase_northern_tides_boss.pf_kill_gatekeeper",
    ],
    encounters: { enc_south_tides_m07: 0x0b2207ec, enc_north_tides_m07: 0xe2e79d8e },
    regions: { "0x8E80D8BE": [24], complex: [32], southern_tides: [168], northern_tides: [104] },
    minMembers: 10,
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
      const setsOf = new Map();
      for (const s of bundles.slices ?? []) {
        const hash = s.region_hash >>> 0;
        setsOf.set(hash, [...(setsOf.get(hash) ?? []), s.slice_set].sort((x, y) => x - y));
      }
      const hashOfName = (name) => (/^0x/i.test(name) ? Number(name) >>> 0 : bs.api.fnv1(name) >>> 0); // a public slice set whose name was not found is its region hash
      for (const [name, sets] of Object.entries(strike.regions)) {
        assert.deepEqual(setsOf.get(hashOfName(name)), sets, `${name} is the region of slice set(s) ${sets}`);
      }
      assert.ok(setsOf.get(hashOfName(strike.start[0]))?.includes(strike.startSlice), "the start region holds the slice one run of the live capture starts in");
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
