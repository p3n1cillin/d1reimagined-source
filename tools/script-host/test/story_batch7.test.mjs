// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The project's own scripts for four story missions without a restored one, A Kell Rising
// (ps4/scripts/56578/mission_pursuit), Queen's Ransom (mission_traitor), Cayde's Stash (mission_elevator) and Lost to Light
// (mission_deja, the activity-238 path): each compiles on its own, its bundle names are the ones the content's group ids are the FNV-1 of (a
// bundle no name was found for is a file named for its group id), and, against the private content export, it runs offline from phase 0 to
// activity_complete with the lab assist releasing the player-only waits, through the phases in the order the README gives, from the start
// slice one run of the live capture (Xbox 360, build 51539) shows. The compile tests need only BullShcript; the replays skip without
// D1_BUNDLES_DIR (the content export), saying so. Modelled on story_batch6.test.mjs.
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
    world: "mission_pursuit",
    binder: 0x4786c0e0,
    title: "A Kell Rising",
    phaseBundle: "mission_pursuit",
    start: ["baby_dock", "phase_baby_dock_main"],
    startSlice: 8,
    phases: [
      ["phase_baby_dock_main", "baby_dock"],
      ["phase_dock_main", "baby_dock"],
      ["phase_thieves_den_main", "dock"],
      ["phase_thieves_den_boss", "thieves_den"],
      ["phase_thieves_den_end", "thieves_den"],
    ],
    objectives: [
      "phase_baby_dock_main.pike_trigger_volume_objective", "phase_baby_dock_main.pool_trigger_volume_objective", "phase_baby_dock_main.kill_tank_generic_objective",
      "phase_dock_main.skolas_trigger_volume_objective", "phase_dock_main.damage_skolas_generic_objective", "phase_dock_main.summit_trigger_volume_objective",
      "phase_dock_main.kill_summit_generic_objective", "phase_thieves_den_main.ledge_trigger_volume_objective",
      "phase_thieves_den_boss.kill_mesa_generic_objective", "phase_thieves_den_boss.kill_pit_generic_objective",
    ],
    encounters: { bundle_6d57825c: 0x6d57825c, bundle_53a9d3d7: 0x53a9d3d7, bundle_a4930efa: 0xa4930efa },
    regions: { baby_dock: [8], dock: [48], thieves_den: [184] },
    minMembers: 10,
  },
  {
    world: "mission_traitor",
    binder: 0x4786c0e0,
    title: "Queen's Ransom",
    phaseBundle: "mission_traitor",
    start: ["warp_ruins", "phase_lower_tower_main"],
    startSlice: 224,
    phases: [
      ["phase_lower_tower_main", "warp_ruins"],
      ["phase_lower_tower_elevator", "lower_tower"],
      ["phase_tower_cross", "lower_tower"],
      ["phase_tower_find", "tower"],
      ["phase_tower_kill", "tower"],
      ["phase_tower_outro", "tower"],
    ],
    objectives: [
      "phase_lower_tower_main.pf_enter_lower_tower", "phase_lower_tower_elevator.pf_eliminate_vanguard", "phase_lower_tower_elevator.pf_tower_elevator",
      "phase_tower_cross.pf_ascend_tower", "phase_tower_cross.pf_cross_chasm", "phase_tower_find.pf_find_boss", "phase_tower_kill.pf_kill_boss",
    ],
    // a trigger and its volume whose rows carry no phase prefix: the host binds a phase member under the phase's name and then bare
    bare: ["pt_venus_m09_cue1_alt2", "tv_venus_m09_cue1_alt2"],
    encounters: { bundle_253d3c66: 0x253d3c66, bundle_8a595800: 0x8a595800 },
    regions: { warp_ruins: [224], lower_tower: [96], tower: [192] },
    minMembers: 10,
  },
  {
    world: "mission_elevator",
    binder: 0x4786c0e0,
    title: "Cayde's Stash",
    phaseBundle: "mission_elevator",
    start: ["blast", "goto_ship_phase"],
    startSlice: 16,
    phases: [
      ["goto_ship_phase", "blast"],
      ["gantry_ball_phase", "blast"],
      ["climb_ball_phase", "ball"],
      ["boss_ball_phase", "ball"],
      ["get_item_ball_phase", "ball"],
    ],
    objectives: [
      "goto_ship_phase.goto_ship_trigger_volume_objective", "gantry_ball_phase.goto_ball", "gantry_ball_phase.goto_bridge", "gantry_ball_phase.gantry_objective",
      "climb_ball_phase.goto_boss_trigger_volume_objective", "boss_ball_phase.pf_gen_obj_boss", "get_item_ball_phase.pf_objective_button_loot",
    ],
    encounters: { bundle_4a0f2dd9: 0x4a0f2dd9, bundle_73410941: 0x73410941, bundle_9d6d5f70: 0x9d6d5f70 },
    regions: { blast: [16], ship: [168], ball: [8] },
    minMembers: 10,
  },
  {
    world: "mission_deja",
    binder: 0x4786c0e0,
    title: "Lost to Light",
    phaseBundle: "mission_deja",
    start: ["lowercitadel", "goto_selection_phase"],
    startSlice: 40,
    phases: [
      ["goto_selection_phase", "lowercitadel"],
      ["selection_entrance_phase", "selection"],
      ["selection_boss_phase", "selection"],
      ["selection_crystal_phase", "selection"],
      ["selection_escape_phase", "selection"],
      ["strength_escape_a_phase", "strength"],
      ["strength_escape_b_phase", "strength"],
      ["goto_launchtubes_phase", "strength"],
      ["launchtubes_escape_a_phase", "launchtubes"],
      ["launchtubes_escape_b_phase", "launchtubes"],
      ["moonbay_phase", "launchtubes"],
    ],
    // one entry per announce() (or set_incoming() for the dummy objective, which has no incoming or completion line), in file order: the goto and the
    // escape objectives come twice (one run of the live capture shows each announced again)
    objectives: [
      "goto_selection_phase.goto_selection_objective", "selection_entrance_phase.goto_selection_objective", "selection_boss_phase.kill_boss_objective",
      "selection_boss_phase.gather_shard_objective", "selection_crystal_phase.dummy_objective", "selection_escape_phase.escape_objective",
      "strength_escape_a_phase.pick_up_key_objective", "strength_escape_b_phase.escape_objective",
    ],
    // objective rows with no phase prefix: the host binds each phase member under the phase's name and then bare
    bare: ["goto_selection_objective", "kill_boss_objective", "gather_shard_objective", "escape_objective", "pick_up_key_objective"],
    encounters: { bundle_f9ce1750: 0xf9ce1750, bundle_63e75cfa: 0x63e75cfa, bundle_72133705: 0x72133705, bundle_f3b33635: 0xf3b33635 },
    regions: { lowercitadel: [40], selection: [80], strength: [88], launchtubes: [24] },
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
function declaredMembersProblems(bs, scripts, activity, content, phaseBundle, bare = []) {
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
        // a row that carries no phase prefix (Paradox's five story objectives) is the phase member's row by its bare name: the host looks a
        // phase member up under the phase's name and then bare
        const bareName = name.replace(/^[^.]+\./, "");
        const row = rows.get(name) ?? (bare.some((b) => bareName === b || bareName.startsWith(`${b}.`)) ? rows.get(bareName) : undefined);
        if (!row) problems.push(`${where}: ${name} (${type}) is not a row`);
        else if (row.typeId !== want) problems.push(`${where}: ${name} is a ${type} but the row's type is ${row.typeId}`);
      }
    }
  };
  const root = byGroup.get(typeof phaseBundle === "number" ? phaseBundle >>> 0 : bs.api.fnv1(phaseBundle) >>> 0);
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
      assert.equal(activity.start.startSlice, strike.start[0], "the mission starts in the region one run of the live capture shows");
      assert.equal(activity.missions.length, strike.phases.length);
      // the objectives each phase runs, in the order one run of the live capture shows them: the announce() calls of the phase files, in file order
      const announced = [];
      strike.phases.forEach(([phase], i) => {
        const text = readFileSync(join(FOLDER, `es/${world}/${world}/${world}_mission${i + 1}.esp`), "utf8");
        for (const m of text.matchAll(/^\s+(\w+)\.(?:announce|set_incoming)\(\)$/gm)) announced.push(`${phase}.${m[1]}`);
      });
      assert.deepEqual(announced, strike.objectives, "the objectives, in the order one run of the live capture shows");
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
      const { checked, problems } = declaredMembersProblems(bs, scripts, scripts.activity(world), readBundlesFile(bundlesFile), strike.phaseBundle, strike.bare);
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

      // every objective the script announces must really be the row it drives: its row changes go out, and the rows first change in the order the
      // objectives are announced (a row that carries no phase prefix is the phase member's row by its bare name)
      const group = bs.api.fnv1(typeof strike.phaseBundle === "number" ? "" : strike.phaseBundle) >>> 0;
      const rowsOfBundle = bundles.bundles.find((b) => b.bundle >>> 0 === group).rows;
      const expected = [];
      for (const full of strike.objectives) {
        const [phase, name] = full.split(".");
        const row =
          rowsOfBundle.find((r) => r.name === `${phase}.${name}._player_objective`) ??
          rowsOfBundle.find((r) => r.name === `${name}._player_objective`) ??
          rowsOfBundle.find((r) => r.name === `${phase}.${name}`);
        assert.ok(row, `${full} is a row`);
        if (!expected.includes(row.typeIndex)) expected.push(row.typeIndex);
      }
      const driven = [];
      for (const m of messages) {
        if (m.type !== "rows") continue;
        for (const c of m.changes) {
          if (c.kind === "playerObjective" && c.item.bundle >>> 0 === group && !driven.includes(c.item.typeIndex)) driven.push(c.item.typeIndex);
        }
      }
      assert.deepEqual(driven, expected, "the objective rows change in the order the objectives are announced");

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
