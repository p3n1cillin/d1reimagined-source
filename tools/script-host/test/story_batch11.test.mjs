// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The project's own scripts for three quest worlds that had only the start-only stub: Fear's Embrace (ps4/scripts/56578/mission_microwave),
// Bottle the Arc (mission_marathon_warlock) and Shadows at Twilight (pvp_city_defense_carbon): each compiles on its own, its bundle names
// are the ones the content's group ids are the FNV-1 of (a bundle no name was found for is a file named for its group id), and, against
// the private content export, it runs offline from phase 0 to activity_complete with the lab assist releasing the player-only waits,
// through its phases in order. Each world has one live capture (Xbox 360, build 51539) that backs only the world's identity and its start
// slice; the order of the phases and objectives is inferred from the row names (the READMEs say how). The compile tests need only
// BullShcript; the replays skip without D1_BUNDLES_DIR (the content export), saying so. Modelled on story_batch10.test.mjs.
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
// each is its bundle name) and the slice sets each region name must be. The start slices, slice sets and regions below are inferred from
// the row names and the world table: test targets, not constants. liveStart is the start slice one run of the live capture (Xbox 360,
// build 51539) of the world shows: it must be a slice set of the world, and where it differs from the world table's start the README says so.
const SOURCE = (what) => `the ${what} the world table and the row names give (the live capture, Xbox 360, build 51539, backs only the identity and the start slice)`;

const STRIKES = [
  {
    world: "mission_microwave",
    binder: 0x4786c0e0,
    title: "Fear's Embrace",
    phaseBundle: "mission_microwave",
    start: ["airfield", "airfield_phase"],
    startSlice: 0,
    liveStart: 8,
    phases: [
      ["airfield_phase", "airfield"],
      ["base_entrance_phase", "base"],
      ["base_boss_phase", "base"],
    ],
    objectives: [
      "airfield_phase.track_shade_objective",
      "base_entrance_phase.kill_taken_objective",
      "base_boss_phase.kill_shade_objective",
    ],
    bare: ["track_shade_objective", "kill_taken_objective", "kill_shade_objective"],
    encounters: { bundle_d46e0aaa: 0xd46e0aaa, bundle_6bb0c6e1: 0x6bb0c6e1 },
    regions: { airfield: [0], base: [8] },
    minMembers: 10,
  },
  {
    world: "mission_marathon_warlock",
    binder: 0x4786c0e0,
    title: "Bottle the Arc",
    phaseBundle: 0x9b7e4984,
    start: ["0xB5B5F1FE", "cleanse_arc_01_phase"],
    startSlice: 0,
    liveStart: 1,
    phases: [
      ["cleanse_arc_01_phase", "0xB5B5F1FE"],
      ["attune_arc_02_phase", "0xB5B5F1FE"],
      ["attune_arc_cinematic_02a_phase", "0xB5B5F1FE"],
      ["unleash_arc_03_phase", "0xB5B5F1FE"],
    ],
    objectives: [
      "cleanse_arc_01_phase.pf_obj_cleanse_arc",
      "attune_arc_02_phase.pf_obj_attune_arc",
      "unleash_arc_03_phase.pf_obj_unleash_arc",
    ],
    encounters: { bundle_89f003d7: 0x89f003d7, bundle_5520742a: 0x5520742a, bundle_81a527d2: 0x81a527d2 },
    regions: { "0xB5B5F1FE": [0, 1] },
    minMembers: 10,
  },
  {
    world: "pvp_city_defense_carbon",
    binder: 0x4786c0e0,
    title: "Shadows at Twilight",
    phaseBundle: 0x1b5f889f,
    start: ["pvp_city_defense", "carbon_phase00"],
    startSlice: 0,
    liveStart: 0,
    phases: [["carbon_phase00", "pvp_city_defense"]],
    objectives: ["carbon_phase00.carbon_generic_objective"],
    encounters: { bundle_542fad1e: 0x542fad1e },
    regions: { pvp_city_defense: [0] },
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
      // the objectives each phase runs, in the order of the phase files (a world with a capture: the order one run of the live capture shows; the others: inferred): the announce() calls of the phase files, in file order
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
      // the start slice one run of the live capture (Xbox 360, build 51539) shows is a slice set of the world; where it is not the start
      // region's, the README records the difference
      assert.ok((bundles.slices ?? []).some((s) => s.slice_set === strike.liveStart), `slice set ${strike.liveStart}, the live capture's start, is one of the world's`);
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
