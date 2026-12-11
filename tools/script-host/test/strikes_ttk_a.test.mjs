// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The project's own scripts for four Destiny 1 strikes of the Taken King content (ps4/scripts/56578/
// strike_pandora, strike_reliquary, strike_overlord, strike_kingpin): each compiles on its own, its
// bundle names are the ones the content's group ids are the FNV-1 of (where a bundle's name was found),
// and, against the private content export, it runs offline from phase 0 to activity_complete with the
// lab assist releasing the player-only waits. The compile tests need only BullShcript; the replays
// skip without D1_BUNDLES_DIR (the content export), saying so.
//
// The world's binder (the world group of the activity table) is not in the folders: the script host
// writes it in memory from the content's rows (synthesiseLifetimeBinders).
// Offline: no emulator, no client, no player. The phase order, the start slice and the phase slices are
// the live capture's (Xbox 360, build 51539, the same worlds); the flow inside a phase is read from row
// names only. Nothing here says a strike works in game.

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { findBullshcript, loadBullshcript } from "../src/bullshcript.mjs";
import { IncidentTable } from "../src/incidents.mjs";
import { ScriptSet, scriptsDirFromEnv, synthesiseLifetimeBinders } from "../src/scripts.mjs";
import { ActivitySession, bundlesPathFor, readBundlesFile } from "../src/session.mjs";
import { NATIVE_ROW_TYPE, STAND_IN_ROW_TYPE, types56578 } from "../src/types56578.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPTS = resolve(HERE, "../../../ps4/scripts/56578");

// For each strike: its world, the bundle that holds its phase rows, the phase rows in the
// order the strike plays them (the live capture's, Xbox 360, build 51539; the two wormway phases of kingpin are inferred) with the region each plays in,
// the encounter bundles (`named`: the file name is the FNV-1 preimage of the group id; otherwise
// the file name is ours and the bundle's name was not found) and the slice set each region name
// must be.
const STRIKES = [
  {
    world: "strike_pandora",
    title: "The Sunless Cell",
    phaseBundle: "strike_pandora",
    binder: "0xf29221f5",
    start: ["0x7DB16DB9", "pandora_block_goto_phase"],
    phases: [
      ["pandora_block_goto_phase", "0x7DB16DB9"],
      ["pandora_tower_goto_phase", "block"],
      ["pandora_tower_open_cell_phase", "tower"],
      ["pandora_tower_defeat_taken_phase", "tower"],
      ["pandora_cell_goto_phase", "tower"],
      ["pandora_cell_intro_phase", "cell"],
      ["pandora_cell_boss_phase", "cell"],
      ["pandora_cell_post_boss_phase", "cell"],
    ],
    encounters: [
      { file: "enc_block_pandora", group: 0x62f33e56, named: false },
      { file: "enc_tower_pandora", group: 0x36befb56, named: false },
      { file: "enc_cell_pandora", group: 0xc6b5b997, named: false },
    ],
    regions: { "0x7DB16DB9": 152, block: 0, tower: 136, cell: 24 },
    minMembers: 100,
  },
  {
    world: "strike_reliquary",
    title: "Fallen S.A.B.E.R.",
    phaseBundle: "strike_reliquary",
    binder: "0xf29221f5",
    start: ["dry_sea", "goto_drysea_phase"],
    phases: [
      ["goto_drysea_phase", "dry_sea"],
      ["warsat_hiveshore_phase", "hive_shore"],
      ["goto_hiveshore_phase_reliquary", "hive_shore"],
      ["access_minda_phase", "mind_a"],
      ["fodder_crypt_phase", "mind_a"],
      ["kill_crypt_phase", "crypt"],
      ["cleanup_crypt_phase", "crypt"],
    ],
    encounters: [
      { file: "enc_hive_shore_reliquary", group: 0x3e36929d, named: false },
      { file: "enc_mind_a_reliquary", group: 0x31978f1d, named: false },
      { file: "enc_crypt_reliquary", group: 0xd420fc29, named: false },
    ],
    regions: { dry_sea: 88, hive_shore: 120, mind_a: 128, crypt: 40 },
    minMembers: 100,
  },
  {
    world: "strike_overlord",
    title: "Shield Brothers",
    phaseBundle: "strike_overlord",
    binder: "0xf29221f5",
    start: ["0x7DB16DB9", "overlord_hold_goto_phase"],
    phases: [
      ["overlord_hold_goto_phase", "0x7DB16DB9"],
      ["overlord_hold_door_phase", "hold"],
      ["overlord_hold_tank_phase", "hold"],
      ["overlord_deck_goto_phase", "hold"],
      ["overlord_crux_goto_phase", "deck"],
      ["overlord_crux_boss_phase", "crux"],
      ["overlord_crux_post_boss_phase", "crux"],
    ],
    encounters: [
      { file: "enc_hold_overlord", group: 0xeff1b0c8, named: false },
      { file: "enc_deck_overlord", group: 0xce021118, named: false },
      { file: "enc_crux_overlord", group: 0xfe74a4d7, named: false },
    ],
    regions: { "0x7DB16DB9": 152, hold: 96, deck: 88, crux: 80 },
    minMembers: 100,
  },
  {
    world: "strike_kingpin",
    title: "Blighted Chalice",
    phaseBundle: "strike_kingpin",
    binder: "0x4786c0e0",
    start: ["wormway", "locked_wormway_phase"],
    phases: [
      ["locked_wormway_phase", "wormway"],
      ["scan_wormway_phase", "wormway"],
      ["goto_lowercitadel_phase", "lowercitadel"],
      ["goto_wisdom_phase", "wisdom"],
      ["goto_reactor_phase", "reactor"],
      ["outer_reactor_phase", "reactor"],
      ["boss_reactor_phase", "reactor"],
      ["end_reactor_phase", "reactor"],
    ],
    encounters: [
      { file: "strike_kingpin_lowercitadel", group: 0x6795a4ee, named: true },
      { file: "strike_kingpin_wisdom", group: 0xfd4a8ee2, named: true },
      { file: "strike_kingpin_wormway", group: 0xa773c623, named: true },
      { file: "strike_kingpin_reactor", group: 0x41a5545b, named: true },
    ],
    regions: { lowercitadel: 40, wisdom: 104, wormway: 112, reactor: 72 },
    minMembers: 100,
  },
];

const ASSIST_SECONDS = 20; // the lab's usual delay (D1_AH_SCRIPTS_ASSIST), ours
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
      assert.ok(files.length >= 10, "the folder has its scripts");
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
      assert.equal(activity.start.startSlice, strike.start[0], "the strike starts in the region the activity table names");
      assert.equal(activity.missions.length, strike.phases.length);
      const errors = [...scripts.errorsByPath].flatMap(([path, list]) => list.map((e) => `${path}:${e}`));
      assert.deepEqual(errors, []);
      for (const { file, group, named } of strike.encounters) {
        const path = join(FOLDER, `es/${world}/${world}/${file}.es`);
        assert.ok(existsSync(path), `${file}.es is the encounter's script`);
        if (named) assert.equal(bs.api.fnv1(file) >>> 0, group, `${file} is fnv1 of its bundle's group id`);
        const decl = scripts.schemaOf(scripts.files.find((f) => basename(f.path) === `${file}.es`).path);
        assert.equal(decl.activityBundleName >>> 0, group, `${file} runs in the bundle 0x${group.toString(16)}`);
      }
    });
  });

  describe(`${strike.title}: the replay on the content export`, { skip: skipReplay }, () => {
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
      const synth = synthesiseLifetimeBinders(ScriptSet.fromDir(bs.api, FOLDER), bundles);
      assert.deepEqual(synth.notes, [`synthesised a lifetime binder for bundle ${strike.binder}`], "only the world's group needs one");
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
