// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The project's own scripts for three quest worlds that had only the start-only stub: A March of Fire (ps4/scripts/56578/quest_rock),
// A Ranger Lost (quest_scissors) and A Khvostov Rising (mission_memory): each compiles on its own, its bundle names are the ones the
// content's group ids are the FNV-1 of (a bundle no name was found for is a file named for its group id), and, against the private content
// export, it runs offline from phase 0 to activity_complete with the lab assist releasing the player-only waits, through its phases in
// order. None of the three has a live capture: the order of the phases and objectives, the start slice and every wait are inferred from the
// row names (the READMEs say how). The compile tests need only BullShcript; the replays skip without D1_BUNDLES_DIR (the content export),
// saying so. Modelled on story_batch12.test.mjs.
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

// For each mission: its world, the bundle that holds its phase rows (a group id when no name was found), the phase rows in the order the
// mission plays them with the region each plays in, the objectives each phase announces in order, the encounter bundles (the file name of
// each is its bundle name) and the slice sets each region name must be. There is no capture of any of the three: the start slices, slice
// sets, regions and orders below are inferred from the row names and the world table: test targets, not constants.
const SOURCE = (what) => `the ${what} the world table and the row names give (no live capture exists for these worlds)`;

const STRIKES = [
  {
    world: "quest_rock",
    binder: 0x4786c0e0,
    title: "A March of Fire",
    phaseBundle: "quest_rock",
    start: ["plaza", "phase_opening_cri"],
    startSlice: 121,
    startState: "phase_opening_cri",
    phases: [
      ["phase_opening_cri", "plaza"],
      ["phase_engineering_goto", "engineering"],
      ["phase_engineering_get_cache", "engineering"],
      ["phase_dig_site_goto", "dig_site"],
      ["phase_dig_site_kill_vex", "dig_site"],
      ["phase_dig_site_scan", "dig_site"],
    ],
    objectives: [
      "phase_engineering_goto.pf_obj_travel_to_st",
      "phase_engineering_get_cache.pf_obj_find_antenna",
      "phase_dig_site_goto.pf_obj_find_sunbreakers",
      "phase_dig_site_kill_vex.pf_obj_kill_vex",
      "phase_dig_site_scan.pf_obj_scan_titan",
    ],
    encounters: { bundle_7e4ce41d: 0x7e4ce41d, bundle_ff87b71e: 0xff87b71e },
    regions: { plaza: [120, 121], engineering: [56], dig_site: [40] },
    minMembers: 10,
  },
  {
    world: "quest_scissors",
    binder: 0x4786c0e0,
    title: "A Ranger Lost",
    phaseBundle: "quest_scissors",
    start: ["southern_tides", "phase_opening_cri"],
    startSlice: 169,
    startState: "phase_opening_cri",
    phases: [
      ["phase_opening_cri", "southern_tides"],
      ["phase_northerntides_goto", "northern_tides"],
      ["phase_northerntides_track", "northern_tides"],
      ["phase_northerntides_kill", "northern_tides"],
      ["phase_northerntides_gate", "northern_tides"],
    ],
    objectives: [
      "phase_northerntides_goto.pf_obj_northerntides_goto",
      "phase_northerntides_track.pf_obj_northerntides_tvo",
      "phase_northerntides_kill.pf_obj_northerntides_kill",
      "phase_northerntides_gate.pf_obj_northerntides_ghost",
    ],
    encounters: { bundle_e33925e9: 0xe33925e9 },
    regions: { southern_tides: [168, 169], northern_tides: [104] },
    minMembers: 10,
  },
  {
    world: "mission_memory",
    binder: 0x4786c0e0,
    title: "A Khvostov Rising",
    phaseBundle: "mission_memory",
    start: ["hangar", "phase_hinthangar"],
    startSlice: 80,
    phases: [
      ["phase_hinthangar", "hangar"],
      ["phase_hintgraveyard", "graveyard"],
      ["phase_hintbreach", "breach"],
      ["phase_combatbreach", "breach"],
      ["phase_hinthighway", "highway"],
    ],
    objectives: [
      "phase_hinthangar.pobj_hinthangar",
      "phase_hintgraveyard.pobj_gotograveyard",
      "phase_hintgraveyard.pobj_chasecaptain",
      "phase_hintbreach.pobj_goto_breach",
      "phase_hintbreach.pobj_hintbreach",
      "phase_combatbreach.pobj_combatbreach",
      "phase_combatbreach.pobj_stashbreach",
      "phase_hinthighway.pobj_gotorail",
      "phase_hinthighway.pobj_storm_ketch",
    ],
    encounters: { bundle_82e0ce44: 0x82e0ce44, bundle_dc87362c: 0xdc87362c, bundle_d04b35d2: 0xd04b35d2, bundle_3d46de1e: 0x3d46de1e },
    regions: { hangar: [80], graveyard: [56], breach: [16], highway: [88] },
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
      assert.equal(activity.start.startSlice, strike.start[0], `the mission starts in ${SOURCE("region")}`);
      assert.equal(activity.missions.length, strike.phases.length);
      // the objectives each phase runs, in the order of the phase files (inferred from the row names: no capture exists): the announce() calls of the phase files, in file order
      const announced = [];
      strike.phases.forEach(([phase], i) => {
        const text = readFileSync(join(FOLDER, `es/${world}/${world}/${world}_mission${i + 1}.esp`), "utf8");
        for (const m of text.matchAll(/^\s+(\w+)\.announce\(\)$/gm)) announced.push(`${phase}.${m[1]}`);
      });
      assert.deepEqual(announced, strike.objectives, "the objectives, in the order of the phase files");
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
      assert.ok(setsOf.get(hashOfName(strike.start[0]))?.includes(strike.startSlice), `the start region holds the ${SOURCE("start slice")}`);
      if (strike.startState) {
        // the start slice's state is named for the start phase: its state hash is the FNV-1 of the phase's name (a reading of ours, not a capture)
        const slice = (bundles.slices ?? []).find((s) => s.slice_set === strike.startSlice);
        assert.equal(slice?.state_hash >>> 0, bs.api.fnv1(strike.startState) >>> 0, `slice set ${strike.startSlice}'s state hash is the FNV-1 of ${strike.startState}`);
      }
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

      // every squad and object a phase file declares (a squad or object row of the phase bundle) is placed: its rows change in the replay
      const phaseGroup = typeof strike.phaseBundle === "number" ? strike.phaseBundle >>> 0 : bs.api.fnv1(strike.phaseBundle) >>> 0;
      const phaseRows = bundles.bundles.find((b) => b.bundle >>> 0 === phaseGroup).rows;
      const phaseChanged = new Set();
      for (const m of messages) {
        if (m.type !== "rows") continue;
        for (const c of m.changes) if (c.item.bundle >>> 0 === phaseGroup) phaseChanged.add(c.item.typeIndex);
      }
      let phaseDeclared = 0;
      strike.phases.forEach(([phase], i) => {
        const text = readFileSync(join(FOLDER, `es/${world}/${world}/${world}_mission${i + 1}.esp`), "utf8");
        const declared = [];
        for (const m of text.matchAll(/^(?:squad|object) (\w+)$/gm)) declared.push(m[1]);
        // an array is placed whole: every element changes
        for (const m of text.matchAll(/^static_array<(?:squad|object), (\d+)> (\w+)$/gm)) for (let n = 0; n < Number(m[1]); n++) declared.push(`${m[2]}[${n}]`);
        for (const name of declared) {
          const row = phaseRows.find((r) => r.name === `${phase}.${name}`);
          assert.ok(row, `${phase}.${name} is a row of the phase bundle`);
          assert.ok(phaseChanged.has(row.typeIndex), `${phase}: ${name} is placed`);
          phaseDeclared += 1;
        }
      });
      console.log(`# ${world}: ${phaseDeclared} squads and objects declared by the phase files, all placed`);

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
        // an instance of a class of ours: every squad or object the class declares (every array element) changes as <instance>.<member>
        const instance = (kind, inst) => {
          const cls = readFileSync(join(FOLDER, `es/${world}/${world}_${kind}.esu`), "utf8");
          let members = 0;
          for (const l of cls.split(/\r?\n/)) {
            const m1 = /^(?:squad|object) (\w+)$/.exec(l);
            const m2 = /^static_array<(?:squad|object), (\d+)> (\w+)$/.exec(l);
            if (m1) { members += 1; assert.ok(rows.includes(`${inst}.${m1[1]}`), `${name}: ${inst}.${m1[1]} is placed`); }
            else if (m2) for (let i = 0; i < Number(m2[1]); i++) { members += 1; assert.ok(rows.includes(`${inst}.${m2[2]}[${i}]`), `${name}: ${inst}.${m2[2]}[${i}] is placed`); }
          }
          assert.ok(members > 0, `${name}: the class of ${inst} declares members`);
        };
        for (const line of head.split(/\r?\n/)) {
          const one = /^(?:squad|object) (\S+)$/.exec(line);
          const many = /^static_array<(?:squad|object), (\d+)> (\S+)$/.exec(line);
          const prefab = new RegExp(`^${world}_(\\w+) (\\S+)$`).exec(line);
          const prefabs = new RegExp(`^static_array<${world}_(\\w+), (\\d+)> (\\S+)$`).exec(line);
          if (one) assert.ok(rows.includes(one[1]), `${name}: ${one[1]} is placed`);
          // an array is placed whole: every element changes (a class instance is checked member by member)
          else if (many) for (let i = 0; i < Number(many[1]); i++) assert.ok(rows.includes(`${many[2]}[${i}]`), `${name}: ${many[2]}[${i}] is placed`);
          else if (prefab) instance(prefab[1], prefab[2]);
          else if (prefabs) for (let i = 0; i < Number(prefabs[2]); i++) instance(prefabs[1], `${prefabs[3]}[${i}]`);
        }
      }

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
