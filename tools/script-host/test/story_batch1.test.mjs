// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The project's own scripts for four story missions without a restored one in this repo, The Sword of Crota
// (ps4/scripts/56578/act_moon_m4_uppercitadel), Ishtar Collective (act_venus_m02_southern_tides), Scourge of Winter
// (act_venus_m06_ketch) and The Buried City (act_mars_m03_penthouse): each compiles on its own, its bundle names are
// the ones the content's group ids are the FNV-1 of, and, against the private content export, it runs offline from
// phase 0 to activity_complete with the lab assist releasing the player-only waits, through the phases in the order
// the live capture (Xbox 360, build 51539) shows, from the start slice the capture shows. The compile tests need only
// BullShcript; the replays skip without D1_BUNDLES_DIR (the content export), saying so. Same shape as
// story_oryx_archive.test.mjs.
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

// For each mission: its world, the bundle that holds its phase rows, the phase rows in the order the capture shows them
// (the last of each is inferred or ours, see each README) with the region each plays in, the objectives each phase
// runs in order (capture), the encounter bundles (the file name of each is its bundle name; one is named for its group
// id) and the slice set each region name must be.
const STRIKES = [
  {
    world: "act_moon_m4_uppercitadel",
    binder: 0x4786c0e0,
    title: "The Sword of Crota",
    phaseBundle: "act_moon_m4_uppercitadel",
    start: ["accelerator", "phase_m4_hellmouth_goto"],
    startSlice: 8,
    phases: [
      ["phase_m4_hellmouth_goto", "accelerator"],
      ["phase_m4_hellmouth", "hellmouth"],
      ["phase_m4_uppercitadel_goto", "uppercitadel"],
      ["phase_m4_uppercitadel", "uppercitadel"],
      ["phase_m4_uppercitadel_darkness", "uppercitadel"],
      ["phase_m4_uppercitadel_close", "uppercitadel"],
    ],
    objectives: ["phase_m4_hellmouth_goto.pf_objective_hellmouth_goto", "phase_m4_hellmouth.pf_objective_hellmouth_henge_goto", "phase_m4_hellmouth.pf_objective_hellmouth_henge_kill", "phase_m4_uppercitadel_goto.pf_objective_uppercitadel_goto", "phase_m4_uppercitadel.pf_objective_uppercitadel_trigger", "phase_m4_uppercitadel.pf_objective_uppercitadel_clear", "phase_m4_uppercitadel.pf_objective_uppercitadel_relic", "phase_m4_uppercitadel_darkness.pf_objective_uppercitadel_kill"],
    encounters: { enc_uppercitadel_m4: 0x502ef696 },
    regions: { accelerator: 8, hellmouth: 16, uppercitadel: 96 },
    minMembers: 40,
  },
  {
    world: "act_venus_m02_southern_tides",
    binder: 0x4786c0e0,
    title: "Ishtar Collective",
    phaseBundle: "act_venus_m02_southern_tides",
    start: ["0x8E80D8BE", "phase00"],
    startSlice: 24,
    phases: [
      ["phase00", "0x8E80D8BE"],
      ["phase_goto_tides", "southern_tides"],
      ["phase01", "southern_tides"],
      ["phase02", "southern_tides"],
      ["phase_southern_tides_outro", "southern_tides"],
    ],
    objectives: ["phase00.ch2m2_enter_bubble", "phase00.ch2m2_collect_loot", "phase_goto_tides.southern_tides_objective", "phase01.southern_tides_objective01", "phase01.pf_po_secure", "phase02.pf_po_analyze", "phase02.pf_po_defend", "phase02.pf_po_return"],
    encounters: { enc_southern_tides_m02: 0x4e2c28e6 },
    regions: { "0x8E80D8BE": 24, headlands: 80, southern_tides: 168 },
    minMembers: 60,
  },
  {
    world: "act_venus_m06_ketch",
    binder: 0x4786c0e0,
    title: "Scourge of Winter",
    phaseBundle: "act_venus_m06_ketch",
    start: ["0x8E80D8BE", "phase_thieves_den_hunt_kell"],
    startSlice: 24,
    phases: [
      ["phase_thieves_den_hunt_kell", "0x8E80D8BE"],
      ["phase_ketch_infiltrate", "dock"],
      ["phase_ketch_goto_throne", "ketch"],
      ["phase_ketch_kill_captain", "ketch"],
      ["phase_ketch_outro", "ketch"],
    ],
    objectives: ["phase_thieves_den_hunt_kell.pf_goto_thieves_den", "phase_thieves_den_hunt_kell.pf_kill_kell", "phase_ketch_infiltrate.pf_goto_dock", "phase_ketch_infiltrate.pf_infiltrate_ketch", "phase_ketch_goto_throne.pf_goto_throne", "phase_ketch_kill_captain.pf_kill_captain"],
    encounters: { enc_thieves_den_m06: 0x993ee7f8, bundle_3a9ab084: 0x3a9ab084, enc_ketch_m06: 0x74ad1531 },
    regions: { "0x8E80D8BE": 24, thieves_den: 184, dock: 48, ketch: 88 },
    minMembers: 50,
  },
  {
    world: "act_mars_m03_penthouse",
    binder: 0x4786c0e0,
    title: "The Buried City",
    phaseBundle: "act_mars_m03_penthouse",
    start: ["plains", "phase_m03_downtown_goto"],
    startSlice: 144,
    phases: [
      ["phase_m03_downtown_goto", "plains"],
      ["phase_m03_downtown", "downtown"],
      ["phase_m03_atrium_goto", "atrium"],
      ["phase_m03_atrium", "atrium"],
      ["phase_m03_penthouse_goto", "penthouse"],
      ["phase_m03_penthouse", "penthouse"],
      ["phase_m03_penthouse_darkness", "penthouse"],
      ["phase_m03_penthouse_close", "penthouse"],
    ],
    objectives: ["phase_m03_downtown_goto.pf_objective_downtown_goto", "phase_m03_downtown.pf_objective_downtown_trigger", "phase_m03_downtown.pf_objective_downtown_interact", "phase_m03_atrium_goto.pf_objective_atrium_goto", "phase_m03_atrium.pf_objective_atrium_trigger", "phase_m03_penthouse_goto.pf_objective_penthouse_goto", "phase_m03_penthouse.pf_objective_penthouse_trigger", "phase_m03_penthouse_darkness.pf_objective_penthouse_generic", "phase_m03_penthouse_close.pf_objective_penthouse_interact"],
    encounters: { enc_atrium_m03: 0x338ed9cb, enc_penthouse_m03: 0xc473ae50 },
    regions: { plains: 144, downtown: 48, atrium: 0, penthouse: 136 },
    minMembers: 50,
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
      assert.ok(files.length >= 7, "the folder has its scripts");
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
