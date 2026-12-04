// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The project's own King's Fall script (ps4/scripts/56578/raid_epiphany): it
// compiles on its own, and, against the private content export, runs offline
// from phase 0 to activity_complete with the lab assist releasing the
// player-only waits. The compile test needs only BullShcript; the replay
// skips without D1_BUNDLES_DIR (the content export), saying so.
//
// Offline: no emulator, no client, no player. Nothing here says the raid works
// in game.

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { findBullshcript, loadBullshcript } from "../src/bullshcript.mjs";
import { IncidentTable } from "../src/incidents.mjs";
import { ScriptSet, scriptsDirFromEnv } from "../src/scripts.mjs";
import { ActivitySession, bundlesPathFor, readBundlesFile } from "../src/session.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const FOLDER = resolve(HERE, "../../../ps4/scripts/56578/raid_epiphany");

// The phase rows in the order the raid plays them, and the mission file each is.
const PHASES = [
  "ring_of_blood_phase",
  "platforming_phase",
  "control_phase",
  "knight_boss_phase",
  "chamber_phase",
  "ogre_boss_phase",
  "traps_phase",
  "scepter_phase",
  "oryx_boss_phase",
];

// Test budgets, ours: an assist of 20 s (the lab's usual) and an hour of script time (the replay
// needs under 2700 s). Not content or community values.
const ASSIST_SECONDS = 20;
const LIMIT_SECONDS = 3600;

const skipCompile = findBullshcript() ? false : "no built BullShcript checkout (set D1_BULLSHCRIPT_DIR)";
const bundlesFile = bundlesPathFor("raid_epiphany");
const mainDir = process.env.D1_SCRIPTS_DIR;
const skipReplay = skipCompile
  ? skipCompile
  : !(mainDir && existsSync(mainDir))
    ? "D1_SCRIPTS_DIR is not set to the local restored-scripts folder (the shared story_common binder comes from it)"
    : !bundlesFile
    ? "D1_BUNDLES_DIR is not set to the content export folder holding raid_epiphany.json"
    : false;
if (skipReplay) {
  console.log(`# raid_epiphany replay skipped: ${skipReplay}`);
}

function sourceFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(path));
    else if (/\.(es|esp|esu|bs)$/.test(entry.name)) out.push(path);
  }
  return out;
}

describe("the King's Fall script folder", () => {
  it("carries the licence header in every script", () => {
    const files = sourceFiles(FOLDER);
    assert.ok(files.length > 20, "the folder has its scripts");
    for (const path of files) {
      const head = readFileSync(path, "utf8").split("\n", 2);
      assert.match(head[0], /^# SPDX-FileCopyrightText: /, path);
      assert.equal(head[1], "# SPDX-License-Identifier: GPL-2.0-or-later", path);
    }
  });

  it("is what D1_SCRIPTS_DIR_FOR=raid_epiphany=<folder> names", () => {
    assert.equal(scriptsDirFromEnv({ D1_SCRIPTS_DIR_FOR: `raid_epiphany=${FOLDER}` }, "raid_epiphany"), FOLDER);
    assert.ok(existsSync(join(FOLDER, "es/raid_epiphany/raid_epiphany.es")));
  });

  it("compiles with no errors and starts activity raid_epiphany with nine phases in order", { skip: skipCompile }, async () => {
    const bs = await loadBullshcript();
    const scripts = ScriptSet.fromDir(bs.api, FOLDER);
    const activity = scripts.activity("raid_epiphany");
    assert.ok(activity, "a script starts raid_epiphany");
    assert.deepEqual(activity.phases.map((p) => p.name), PHASES);
    assert.equal(activity.missions.length, 9);
    const errors = [...scripts.errorsByPath].flatMap(([path, list]) => list.map((e) => `${path}:${e}`));
    assert.deepEqual(errors, []);
  });
});

describe("the King's Fall replay on the content export", { skip: skipReplay }, () => {
  it("runs from phase 0 to activity_complete through every encounter in order, every assist logged", async () => {
    const bs = await loadBullshcript();
    const scripts = ScriptSet.fromDirWithShared(bs.api, FOLDER, mainDir);
    const bundles = readBundlesFile(bundlesFile);
    const session = await ActivitySession.create({
      activity: "raid_epiphany",
      assist: { kinds: new Set(["squad", "trigger", "interactable", "cinematic", "ready"]), seconds: ASSIST_SECONDS },
      bs,
      bundles,
      emit: () => undefined,
      incidents: IncidentTable.load(),
      phaseIndex: 0,
      scripts,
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
    for (let tick = 1; tick <= LIMIT_SECONDS * session.tickHz; tick++) {
      const out = session.handle({ now: tick, type: "tick" });
      take(out);
      if (completeAt === undefined && out.some((m) => m.type === "activity_complete")) {
        completeAt = session.runtime.now;
      }
      if (messages.some((m) => m.type === "ended")) break;
    }

    assert.deepEqual(
      messages.filter((m) => m.type === "phase").map((m) => m.name),
      PHASES,
      "the nine phases, once each, in order"
    );
    assert.ok(completeAt !== undefined, "activity_complete");
    assert.ok(completeAt <= LIMIT_SECONDS, `activity_complete within ${LIMIT_SECONDS} script seconds (at ${completeAt})`);
    assert.ok(messages.some((m) => m.type === "ended"), "the lifetime ends the game");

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

describe("a per-activity folder with shared files from the main folder", { skip: skipCompile }, () => {
  it("takes the shared binders it lacks, lets its own win, and logs where each came from", async () => {
    const { mkdtempSync, mkdirSync, rmSync, writeFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const bs = await loadBullshcript();
    const root = mkdtempSync(join(tmpdir(), "d1-shared-"));
    try {
      const put = (dir, path, text) => {
        mkdirSync(dirname(join(root, dir, path)), { recursive: true });
        writeFileSync(join(root, dir, path), text);
      };
      const binder = (name, extra) =>
        `@activity_bundle("${name}")\nclass c_encounter__${name} : c_encounter:\n    int ${extra}\n`;
      put("main", "bs/activities/common/a_common.bs", binder("a_common", "from_main"));
      put("main", "bs/activities/common/b_common.bs", binder("b_common", "from_main"));
      put("main", "es/world/not_shared.es", "int x\n");
      put("own", "bs/activities/common/b_common.bs", binder("b_common", "from_own"));
      const lines = [];
      const set = ScriptSet.fromDirWithShared(bs.api, join(root, "own"), join(root, "main"), (t) => lines.push(t));
      assert.deepEqual([...set.byPath.keys()].sort(), ["bs/activities/common/a_common.bs", "bs/activities/common/b_common.bs"]);
      assert.match(set.byPath.get("bs/activities/common/b_common.bs").text, /from_own/, "the activity's folder wins");
      assert.match(set.byPath.get("bs/activities/common/a_common.bs").text, /from_main/);
      assert.ok(lines.some((l) => l.includes("a_common.bs") && l.includes("main script folder")));
      assert.ok(lines.some((l) => l.includes("b_common.bs") && l.includes("activity's folder")));
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  });
});
