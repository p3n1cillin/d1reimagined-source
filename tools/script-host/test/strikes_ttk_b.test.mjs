// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The project's own scripts for four more Destiny 1 strikes (ps4/scripts/56578/strike_tracker,
// strike_oath, strike_starfish, strike_turtle_dlc03): each compiles on its own, its bundle names
// are the ones the content's group ids are the FNV-1 of, and, against the private content
// export, it runs offline from phase 0 to activity_complete with the lab assist releasing the
// player-only waits. The compile tests need only BullShcript; the replays skip without
// D1_BUNDLES_DIR (the content export), saying so. Modelled on four_strikes.test.mjs.
//
// The world's binder (the world group, 0x4786c0e0 or 0xf29221f5) is not in the folders: the script host
// writes it in memory from the content's rows (synthesiseLifetimeBinders).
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
// file name of each is its bundle name) and the slice set each region name must be. There is
// no live capture of oath, starfish and turtle: their order is read from the phase rows' own names; strike_tracker's
// order, start and slices are the live capture's (Xbox 360, build 51539, the same world).
const STRIKES = [
  {
    world: "strike_tracker",
    binder: 0x4786c0e0,
    title: "Echo Chamber",
    phaseBundle: "strike_tracker",
    start: ["warp_ruins", "goto_southerntides_phase"],
    phases: [
      ["goto_southerntides_phase", "warp_ruins"],
      ["gates_southerntides_phase", "southern_tides"],
      ["fallen_northerntides_phase", "northern_tides"],
      ["goto_tracker_phase", "northern_tides"],
      ["boss_tracker_phase", "tracker"],
      ["end_tracker_phase", "tracker"],
    ],
    encounters: { strike_tracker_northerntides: 0xebdaafc6, strike_tracker_southerntides: 0x8e24a7e8, strike_tracker_tracker: 0x9a907e17 },
    regions: { warp_ruins: 224, northern_tides: 104, southern_tides: 168, tracker: 200 },
    minMembers: 60,
  },
  {
    world: "strike_oath",
    binder: 0x4786c0e0,
    title: "The Wretched Eye",
    phaseBundle: "strike_oath",
    start: ["bridge", "phase_gotobunker"],
    phases: [
      ["phase_gotobunker", "bridge"],
      ["phase_hubbunker", "bunker"],
      ["phase_midboss", "bunker"],
      ["phase_gotosilo", "silo"],
      ["phase_hubsilo", "silo"],
      ["phase_gotoboss", "silo"],
      ["phase_boss", "silo"],
      ["phase_outro", "silo"],
    ],
    encounters: { enc_oath_bridge: 0xf5babc9e, enc_oath_bunker: 0xf71dac2a, enc_oath_silo: 0xfa12681a },
    regions: { bridge: 24, bunker: 32, silo: 128 },
    minMembers: 60,
  },
  {
    world: "strike_starfish",
    binder: 0xf29221f5,
    title: "Sepiks Perfected",
    phaseBundle: "strike_starfish",
    start: ["rocketyard", "phase00"],
    phases: [
      ["phase00", "rocketyard"],
      ["phase01", "refinery"],
      ["phase02", "refinery"],
      ["phase03", "blast"],
      ["phase04", "blast"],
      ["phase05", "ship"],
      ["phase06", "ship"],
      ["phase07", "ship"],
    ],
    encounters: { enc_blast_starfish: 0xe7a4c0c5, enc_refinery_starfish: 0xb7d71df3, enc_ship_starfish: 0x7e83354d },
    regions: { rocketyard: 112, refinery: 104, blast: 0, ship: 120 },
    minMembers: 60,
  },
  {
    world: "strike_turtle_dlc03",
    binder: 0xf29221f5,
    title: "The Abomination Heist",
    phaseBundle: "strike_turtle_dlc03",
    start: ["launchtubes", "phase00"],
    phases: [
      ["phase00", "launchtubes"],
      ["phase01", "uppercitadel"],
      ["phase02", "lowercitadel"],
      ["phase03", "wormway"],
      ["phase04", "wormway"],
      ["phase05", "wormway"],
    ],
    encounters: { enc_turtle_uppercitadel_dlc03: 0xa576c04e, enc_turtle_lowercitadel_dlc03: 0x256fec07, enc_turtle_wormway_dlc03: 0xf6337af2 },
    regions: { launchtubes: 24, uppercitadel: 96, lowercitadel: 40, wormway: 112 },
    minMembers: 60,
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
