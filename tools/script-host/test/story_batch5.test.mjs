// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The project's own scripts for four story missions without a restored one, Exclusion Zone
// (ps4/scripts/56578/act_mars_m01_valley), The Garden's Spire (act_mars_m05_warbase), A Rising Tide (act_mars_m06_subway)
// and The Black Garden (act_mars_m07_lowergarden): each compiles on its own, its bundle names are the ones the content's
// group ids are the FNV-1 of, and, against the private content export, it runs offline from phase 0 to activity_complete with
// the lab assist releasing the player-only waits, through the phases in the order one run of the live capture (Xbox 360, build
// 51539) shows, from the start slice that run shows. The compile tests need only BullShcript; the replays skip without
// D1_BUNDLES_DIR (the content export), saying so. Modelled on story_batch4.test.mjs.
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
    world: "act_mars_m01_valley",
    binder: 0x4786c0e0,
    title: "Exclusion Zone",
    phaseBundle: "act_mars_m01_valley",
    start: ["plains", "phase_plains_cinematic"],
    startSlice: 145,
    phases: [
      ["phase_plains_cinematic", "plains"],
      ["phase_plains_intro", "plains"],
      ["phase_plains_base", "plains"],
      ["phase_checkpoint", "plains"],
      ["phase_checkpoint_boss", "cabal_checkpoint"],
      ["phase_valley", "cabal_checkpoint"],
    ],
    objectives: [
      "phase_plains_intro.sp_objective_vent", "phase_plains_intro.sp_objective_control", "phase_plains_base.sp_objective_kill",
      "phase_checkpoint.sp_objective_goto", "phase_checkpoint.sp_objective_console", "phase_checkpoint_boss.sp_objective_loot",
      "phase_valley.sp_objective_monitor",
    ],
    encounters: { enc_plains_m01: 0x420903e4, enc_checkpoint_m01: 0x20e6676d },
    regions: { plains: [144, 145], cabal_checkpoint: [24], valley: [208] },
    minMembers: 10,
  },
  {
    world: "act_mars_m05_warbase",
    binder: 0x4786c0e0,
    title: "The Garden's Spire",
    phaseBundle: "act_mars_m05_warbase",
    start: ["plains", "phase_1_rubicon_goto"],
    startSlice: 144,
    phases: [
      ["phase_1_rubicon_goto", "plains"],
      ["phase_3_mesa_goto", "rubicon"],
      ["phase_4_mesa", "mesa"],
      ["phase_5_gatehouse_goto", "mesa"],
      ["phase_6_gatehouse", "gatehouse"],
      ["phase_7_warbase_goto", "gatehouse"],
      ["phase_7_5_warbase", "warbase"],
      ["phase_8_warbase", "warbase"],
      ["phase_warbase_complete", "warbase"],
    ],
    objectives: [
      "phase_1_rubicon_goto.pf_objective_goto", "phase_3_mesa_goto.pf_objective_goto", "phase_4_mesa.pf_objective_button",
      "phase_5_gatehouse_goto.pf_objective_goto", "phase_6_gatehouse.pf_trigger_wall", "phase_6_gatehouse.pf_gen_obj_ambush",
      "phase_6_gatehouse.pf_objective_button_door", "phase_7_warbase_goto.pf_objective_goto", "phase_7_5_warbase.pf_trigger_ascend",
      "phase_7_5_warbase.pf_gen_obj_clear", "phase_8_warbase.pf_objective_button_b", "phase_8_warbase.pf_kill_boss",
      "phase_8_warbase.pf_objective_button_c",
    ],
    encounters: { enc_rubicon_amb1: 0x21709520, enc_gatehouse_m05: 0xdb9e22b4, enc_warbase_m05: 0xf305afe6 },
    regions: { plains: [144], rubicon: [160], mesa: [112], gatehouse: [72], warbase: [224] },
    minMembers: 10,
  },
  {
    world: "act_mars_m06_subway",
    binder: 0x4786c0e0,
    title: "A Rising Tide",
    phaseBundle: "act_mars_m06_subway",
    start: ["plains", "phase_m06_battleground_goto"],
    startSlice: 144,
    phases: [
      ["phase_m06_battleground_goto", "plains"],
      ["phase_m06_battleground", "battleground"],
      ["phase_m06_lobby_goto", "battleground"],
      ["phase_m06_lobby_s", "lobby"],
      ["phase_m06_lobby_n", "lobby"],
      ["phase_m06_subway_goto", "lobby"],
      ["phase_m06_subway", "subway"],
      ["phase_m06_subway_close", "subway"],
    ],
    objectives: [
      "phase_m06_battleground_goto.pf_objective_battleground_goto", "phase_m06_battleground.pf_objective_battleground_interact",
      "phase_m06_lobby_goto.pf_objective_lobby_goto", "phase_m06_lobby_s.pf_objective_lobby_s_trigger",
      "phase_m06_lobby_n.pf_objective_lobby_n_trigger", "phase_m06_subway_goto.pf_objective_subway_goto",
      "phase_m06_subway.pf_objective_kill_warp_gates", "phase_m06_subway.pf_objective_generic_clear",
      "phase_m06_subway_close.pf_objective_subway_interact",
    ],
    encounters: { enc_lobby_m06: 0xf2d4113c, enc_subway_m06: 0xc38f3243, enc_gatehouse_amb1: 0x0f0dd50d },
    regions: { plains: [144], battleground: [8], lobby: [96], subway: [176] },
    minMembers: 10,
  },
  {
    world: "act_mars_m07_lowergarden",
    binder: 0x4786c0e0,
    title: "The Black Garden",
    phaseBundle: "act_mars_m07_lowergarden",
    start: ["plains", "phase_plains"],
    startSlice: 144,
    phases: [
      ["phase_plains", "plains"],
      ["phase_valley", "plains"],
      ["phase_catacombs", "valley"],
      ["phase_uppergarden", "catacombs"],
      ["phase_lowergarden", "uppergarden"],
      ["phase_lowergarden_cinematic", "lowergarden"],
      ["phase_lowergarden_hopdown", "lowergarden"],
      ["phase_lowergarden_darkness", "lowergarden"],
      ["phase_lowergarden_climax", "lowergarden"],
      ["phase_lowergarden_final", "lowergarden"],
    ],
    objectives: [
      "phase_valley.sp_objective_goto", "phase_valley.sp_objective_kill", "phase_valley.sp_objective_gate",
      "phase_catacombs.sp_objective_goto", "phase_uppergarden.sp_objective_pit", "phase_uppergarden.sp_objective_kill",
      "phase_lowergarden.sp_objective_goto", "phase_lowergarden.sp_objective_glyphs", "phase_lowergarden.sp_objective_kiosk",
      "phase_lowergarden.sp_objective_heart_goto", "phase_lowergarden_hopdown.sp_objective_kill",
      "phase_lowergarden_darkness.sp_objective_kill", "phase_lowergarden_climax.sp_objective_kill",
    ],
    encounters: { enc_checkpoint_amb1: 0xdfdd0e7e, enc_catacombs_m07: 0xc1c8a8ac, enc_uppergarden_m07: 0x975aff36, enc_lowergarden_m07: 0x369a44dd },
    regions: { plains: [144], cabal_checkpoint: [24], valley: [208], catacombs: [32], uppergarden: [200], lowergarden: [104, 105] },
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
