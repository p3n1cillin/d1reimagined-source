// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The project's own scripts for four Destiny 1 strikes the Taken King reworked
// (ps4/scripts/56578/mars_portal_1_com01, mars_portal_2_com01, mars_portal_3_com01,
// venus_portal_2_redux), written like the four of four_strikes.test.mjs: each compiles on
// its own, its bundle names are the ones the content's group ids are the FNV-1 of, and,
// against the private content export, it runs offline from phase 0 to activity_complete
// with the lab assist releasing the player-only waits. The compile tests need only
// BullShcript; the replays skip without D1_BUNDLES_DIR (the content export), saying so.
//
// The world's binder (the world group, 0x4786c0e0 for three of the four and 0xf29221f5
// for mars_portal_3_com01) is not in the folders: the script host writes it in memory
// from the content's rows (synthesiseLifetimeBinders).
// Offline: no emulator, no client, no player. Nothing here says a strike works in game.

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

// For each strike: its world, the bundle that holds its phase rows, the phase rows in the
// order the strike plays them with the region each plays in, the encounter bundles (the
// file name of each is its bundle name) and the slice set each region name must be.
const STRIKES = [
  {
    world: "mars_portal_1_com01",
    title: "Dust Palace (the Taken King rework)",
    phaseBundle: "mars_portal1_activity_com01",
    start: ["downtown", "phase00"],
    phases: [
      ["phase00", "downtown"],
      ["phase01", "downtown"],
      ["phase02", "downtown"],
      ["phase03", "downtown"],
      ["phase04", "penthouse"],
      ["phase05", "penthouse"],
      ["phase06", "courtyard"],
      ["phase07", "courtyard"],
      ["phase08", "courtyard"],
    ],
    encounters: { enc_atrium_portal1_com01: 0x1fc59631, enc_penthouse_portal1_com01: 0xb3175896, enc_courtyard_portal1_com01: 0xe577a382 },
    regions: { downtown: 48, penthouse: 136, courtyard: 40 },
    minMembers: 100,
  },
  {
    world: "mars_portal_2_com01",
    title: "Cerberus Vae III (the Taken King rework)",
    phaseBundle: "mars_portal2_activity_com01",
    start: ["mesa", "phase00_mesa_garage_com01"],
    phases: [
      ["phase00_mesa_garage_com01", "mesa"],
      ["phase01_gatehouse_outer_goto_com01", "gatehouse_outer"],
      ["phase02_gatehouse_outer_outpost_com01", "gatehouse_outer"],
      ["phase03_gatehouse_outer_tank_com01", "gatehouse_outer"],
      ["phase04_tank_goto_com01", "tank"],
      ["phase05_tank_commander_com01", "tank"],
      ["phase06_postgame_wrapup_com01", "tank"],
    ],
    encounters: {
      enc_gatehouse_portal2_com01: 0xe27c54a3,
      enc_gatehouse_outer_portal2_com01: 0x0d4148af,
      enc_tank_portal2_com01: 0x5abf636c,
    },
    regions: { mesa: 112, gatehouse_outer: 80, tank: 184 },
    minMembers: 100,
  },
  {
    world: "mars_portal_3_com01",
    worldGroup: 0xf29221f5, // this world's own group (not story_common's 0x4786c0e0)
    title: "The Undying Mind (the Taken King rework)",
    phaseBundle: "mars_portal3_activity_com01",
    start: ["hypogeum", "phase_hypogeum"],
    phases: [
      ["phase_hypogeum", "hypogeum"],
      ["phase_lowergarden", "lowergarden"],
      ["phase_uppergarden", "uppergarden"],
      ["phase_upper_uppergarden", "uppergarden"],
      ["phase_boss", "hypogeum"],
      ["phase_end", "hypogeum"],
    ],
    encounters: { enc_hypogeum_portal3_com01: 0xd50aa1c1, enc_lowergarden_portal3_com01: 0x0a9e846d, enc_uppergarden_portal3_com01: 0xf61961aa },
    regions: { hypogeum: 88, lowergarden: 104, uppergarden: 200 },
    minMembers: 100,
  },
  {
    world: "venus_portal_2_redux",
    title: "Winter's Run (the Taken King rework)",
    phaseBundle: "venus_portal_2_redux",
    start: ["baby_shat", "phase_thieves_den_goto_redux"],
    phases: [
      ["phase_thieves_den_goto_redux", "baby_shat"],
      ["phase_dock_goto_redux", "dock"],
      ["phase_dock_objective1_redux", "dock"],
      ["phase_dock_defend_redux", "dock"],
      ["phase_technogod_goto_redux", "technogod"],
      ["phase_technogod_objective_redux", "technogod"],
      ["phase_technogod_boss_redux", "technogod"],
      ["phase_technogod_outro_redux", "technogod"],
    ],
    encounters: {
      enc_thieves_den_portal2_redux: 0x303a4fc4,
      enc_fallen_dock_portal2_redux: 0xbe11abb8,
      enc_baby_dock_portal2_redux: 0xbf405526,
      enc_technogod_portal2_redux: 0xd2503051,
    },
    regions: { baby_shat: 24, dock: 48, technogod: 176 },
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
      for (const [name, group] of Object.entries(strike.encounters)) {
        assert.equal(bs.api.fnv1(name) >>> 0, group, `${name} is fnv1 of its bundle's group id`);
        assert.ok(existsSync(join(FOLDER, `es/${world}/${world}/${name}.es`)), `${name}.es is the encounter's script`);
      }
    });
  });

  describe(`the ${strike.title} replay on the content export`, { skip: skipReplay }, () => {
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
        assert.equal(hashOf.get(bs.api.fnv1(name) >>> 0), set, `${name} is the region of slice set ${set}`);
      }
      const synth = synthesiseLifetimeBinders(ScriptSet.fromDir(bs.api, FOLDER), bundles);
      const group = (strike.worldGroup ?? 0x4786c0e0).toString(16);
      assert.deepEqual(synth.notes, [`synthesised a lifetime binder for bundle 0x${group}`], "only the world's group needs one");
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
