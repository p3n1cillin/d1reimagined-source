// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The project's own scripts for four story missions without a restored one, Restoration
// (ps4/scripts/56578/act_cosmo_m0_5_hangar), Fist of Crota (quest_bonzo_dlc01), The Silent Fang (quest_infidel) and Wolves' Gambit
// (quest_safari): each compiles on its own, its bundle names are the ones the content's group ids are the FNV-1 of (a bundle no name
// was found for is a file named for its group id), and, against the private content export, it runs offline from phase 0 to
// activity_complete with the lab assist releasing the player-only waits, through the phases in the order one run of the live capture
// (Xbox 360, build 51539) shows, from the start slice that run shows. The compile tests need only BullShcript; the replays skip
// without D1_BUNDLES_DIR (the content export), saying so. Modelled on story_batch8.test.mjs.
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
// with the region each plays in, the objectives each phase announces in order (one run of the live capture), the encounter
// bundles (the file name of each is its bundle name) and the slice sets each region name must be. Phases that run never
// shows are placed by inference; the README says which.
// The start slices, slice sets and regions below are the values of one run of the live capture (Xbox 360, build 51539): test targets, not constants.
const STRIKES = [
  {
    world: "act_cosmo_m0_5_hangar",
    binder: 0x4786c0e0,
    title: "Restoration",
    phaseBundle: "act_cosmo_m0_5_hangar",
    start: ["delta_s", "cosmo_m0_5_phase00_delta_s"],
    startSlice: 56,
    phases: [
      ["cosmo_m0_5_phase00_delta_s", "delta_s"],
      ["cosmo_m0_5_phase01_hangar", "hangar"],
      ["cosmo_m0_5_phase02_hangar", "hangar"],
    ],
    objectives: [
      "cosmo_m0_5_phase00_delta_s.obj_m0_5_o1", "cosmo_m0_5_phase00_delta_s.obj_m0_5_o2", "cosmo_m0_5_phase01_hangar.obj_m0_5_goto_hangar",
      "cosmo_m0_5_phase01_hangar.obj_m0_5_loot",
    ],
    encounters: { bundle_d7f68da0: 0xd7f68da0, bundle_7556a7bb: 0x7556a7bb, bundle_b41e2f1d: 0xb41e2f1d },
    regions: { delta_s: [56], hangar: [104] },
    minMembers: 10,
  },
  {
    world: "quest_bonzo_dlc01",
    binder: 0x4786c0e0,
    title: "Fist of Crota",
    phaseBundle: "quest_bonzo_dlc01",
    start: ["blast", "goto_bonzo_phase00"],
    startSlice: 16,
    phases: [
      ["goto_bonzo_phase00", "blast"],
      ["kill_bonzo_phase01", "hive_shore"],
    ],
    objectives: ["goto_bonzo_phase00.pf_goto_grotto"],
    // objectives that are rows of their own (the host's show/done helpers of the phase drive them)
    shown: ["kill_bonzo_phase01.po_approach", "kill_bonzo_phase01.po_fight"],
    encounters: { bundle_b94fb2d7: 0xb94fb2d7, bundle_478ee338: 0x478ee338, bundle_02136f70: 0x02136f70 },
    regions: { blast: [16], refinery: [152], hive_shore: [120] },
    minMembers: 10,
  },
  {
    world: "quest_infidel",
    binder: 0x4786c0e0,
    title: "The Silent Fang",
    phaseBundle: "quest_infidel",
    start: ["graveyard", "phase_graveyard"],
    startSlice: 96,
    phases: [
      ["phase_graveyard", "graveyard"],
      ["phase_breach", "graveyard"],
      ["phase_highway", "highway"],
      ["phase_highway_end", "highway"],
    ],
    objectives: [
      "phase_breach.cliff_trigger_volume_objective", "phase_highway.cliff_trigger_volume_objective", "phase_highway.kill_captain_generic_objective",
      "phase_highway.final_wave",
    ],
    encounters: { bundle_bf1d6e1a: 0xbf1d6e1a, bundle_bd3354e6: 0xbd3354e6 },
    regions: { graveyard: [96], breach: [24], highway: [112] },
    minMembers: 10,
  },
  {
    world: "quest_safari",
    binder: 0x4786c0e0,
    title: "Wolves' Gambit",
    phaseBundle: "quest_safari",
    start: ["headlands", "phase_headlands"],
    startSlice: 80,
    phases: [
      ["phase_headlands", "headlands"],
      ["phase_baby_ruins", "baby_ruins"],
      ["phase_raid_bridge", "raid_bridge"],
      ["phase_raid_bridge_boss", "raid_bridge"],
      ["phase_raid_bridge_end", "raid_bridge"],
    ],
    objectives: [
      "phase_baby_ruins.trough_trigger_volume_objective", "phase_raid_bridge.vault_trigger_volume_objective",
      "phase_raid_bridge.trough_trigger_volume_objective", "phase_raid_bridge.kill_captain_generic_objective",
      "phase_raid_bridge_boss.kill_all_generic_objective",
    ],
    encounters: { bundle_f300fb1f: 0xf300fb1f },
    regions: { headlands: [80], warp_ruins: [224], baby_ruins: [16], raid_bridge: [128] },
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
        for (const m of text.matchAll(/^\s+(\w+)\.announce\(\)$/gm)) announced.push(`${phase}.${m[1]}`);
      });
      assert.deepEqual(announced, strike.objectives, "the objectives, in the order one run of the live capture shows");
      // objectives that are rows of their own are driven by the phase's show() / done() helpers, in file order
      const shown = [];
      strike.phases.forEach(([phase], i) => {
        const text = readFileSync(join(FOLDER, `es/${world}/${world}/${world}_mission${i + 1}.esp`), "utf8");
        for (const m of text.matchAll(/^[ \t]+show\((\w+)\)$/gm)) shown.push(`${phase}.${m[1]}`);
      });
      assert.deepEqual(shown, strike.shown ?? [], "the rows-of-their-own objectives, in the order one run of the live capture shows");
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

  describe(`the offline, synthetic replay of ${strike.title} on the content export`, { skip: skipReplay }, () => {
    it("binds every declared member to a row of its bundle, with the row's type", async () => {
      const bs = await loadBullshcript();
      const scripts = ScriptSet.fromDir(bs.api, FOLDER);
      const { checked, problems } = declaredMembersProblems(bs, scripts, scripts.activity(world), readBundlesFile(bundlesFile), strike.phaseBundle, strike.bare);
      console.log(`# ${world}: ${checked} declared members checked against their rows`);
      assert.ok(checked > strike.minMembers, `the folder declares many members (${checked})`);
      assert.deepEqual(problems, []);
    });

    it(`runs from phase 0 to activity_complete through the ${strike.phases.length} phases in order, every assist logged (offline, synthetic)`, async () => {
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

      // an objective row of its own must really be the one the script drives: its row changes go out
      const phaseGroup = bs.api.fnv1(strike.phaseBundle) >>> 0;
      const phaseRows = bundles.bundles.find((b) => b.bundle >>> 0 === phaseGroup).rows;
      for (const name of strike.shown ?? []) {
        const row = phaseRows.find((r) => r.name === name);
        assert.ok(row, `${name} is a row of the phase bundle`);
        const driven = messages.some((m) => m.type === "rows" && m.changes.some((c) => c.kind === "playerObjective" && c.item.bundle >>> 0 === phaseGroup && c.item.typeIndex === row.typeIndex));
        assert.ok(driven, `${name} is driven (its row changes)`);
      }

      // every squad and object an encounter script declares (and every prefab instance) is placed: its rows change in the replay, so no
      // placement is vacuous
      const changed = new Set();
      for (const m of messages) {
        if (m.type !== "rows") continue;
        for (const c of m.changes) {
          const row = bundles.bundles.find((b) => b.bundle >>> 0 === c.item.bundle >>> 0)?.rows.find((r) => r.typeIndex === c.item.typeIndex);
          if (row) changed.add(`${c.item.bundle >>> 0}:${row.name}`);
        }
      }
      for (const name of Object.keys(strike.encounters)) {
        const group = strike.encounters[name] >>> 0;
        const text = readFileSync(join(FOLDER, `es/${world}/${world}/${name}.es`), "utf8");
        const head = text.slice(text.indexOf("@activity_bundle"), text.indexOf("def place_group"));
        const rows = [...changed].filter((k) => k.startsWith(`${group}:`)).map((k) => k.slice(String(group).length + 1));
        for (const line of head.split(/\r?\n/)) {
          const one = /^(?:squad|object) (\S+)$/.exec(line);
          const many = /^static_array<(?:squad|object), (\d+)> (\S+)$/.exec(line);
          const prefab = new RegExp(`^${world}_(\\w+) (\\S+)$`).exec(line);
          if (one) assert.ok(rows.includes(one[1]), `${name}: ${one[1]} is placed`);
          // an array is placed whole: every element changes (a prefab instance is checked by any of its rows: the patrol prefabs
          // hold rows the script does not place on purpose)
          else if (many) for (let i = 0; i < Number(many[1]); i++) assert.ok(rows.includes(`${many[2]}[${i}]`), `${name}: ${many[2]}[${i}] is placed`);
          else if (prefab) {
            // an instance of a class of ours: every squad or object the class declares (every array element) changes as <instance>.<member>
            const cls = readFileSync(join(FOLDER, `es/${world}/${world}_${prefab[1]}.esu`), "utf8");
            let members = 0;
            for (const l of cls.split(/\r?\n/)) {
              const m1 = /^(?:squad|object) (\w+)$/.exec(l);
              const m2 = /^static_array<(?:squad|object), (\d+)> (\w+)$/.exec(l);
              if (m1) { members += 1; assert.ok(rows.includes(`${prefab[2]}.${m1[1]}`), `${name}: ${prefab[2]}.${m1[1]} is placed`); }
              else if (m2) for (let i = 0; i < Number(m2[1]); i++) { members += 1; assert.ok(rows.includes(`${prefab[2]}.${m2[2]}[${i}]`), `${name}: ${prefab[2]}.${m2[2]}[${i}] is placed`); }
            }
            assert.ok(members > 0, `${name}: the class of ${prefab[2]} declares members`);
          }
        }
      }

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
