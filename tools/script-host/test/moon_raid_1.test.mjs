// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The project's own Crota's End script (ps4/scripts/56578/moon_raid_1): it
// compiles on its own, its bundle names are the ones the content's group ids
// are the FNV-1 of, and, against the private content export, it runs offline
// from phase 0 to activity_complete with the lab assist releasing the
// player-only waits. The compile test needs only BullShcript; the replay skips
// without D1_BUNDLES_DIR (the content export), saying so.
//
// The world's binder (bundle "raid_common") is not in the folder: it is the
// same two rows every binder binds, and the test writes it into a scratch copy
// of the folder. Offline: no emulator, no client, no player. Nothing here says
// the raid works in game.

import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { findBullshcript, loadBullshcript } from "../src/bullshcript.mjs";
import { IncidentTable } from "../src/incidents.mjs";
import { ScriptSet, scriptsDirFromEnv } from "../src/scripts.mjs";
import { ActivitySession, bundlesPathFor, readBundlesFile } from "../src/session.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const FOLDER = resolve(HERE, "../../../ps4/scripts/56578/moon_raid_1");

// The phase rows in the order the raid plays them.
const PHASES = [
  "raid1_hellmouth_descent_phase",
  "raid1_abyss_maze_phase",
  "raid1_lens_bridge_phase",
  "raid1_lens_hall_phase",
  "raid1_lens_council_phase",
  "raid1_lens_finale_phase",
];

// The encounter bundles and the group ids the content gives them (FNV-1 of the name).
const ENCOUNTERS = {
  raid1_abyss_maze: 0xf72adf7f,
  raid1_lens_bridge: 0x94b164df,
  raid1_lens_hall: 0xd60047f1,
  raid1_lens_council: 0x51d22aa9,
  raid1_lens_finale: 0xcbf226c5,
  moon_raid_1: 0xf8b8a075,
  raid_common: 0x24c67333,
};

const ASSIST_SECONDS = 20;
const LIMIT_SECONDS = 3600;

const skipCompile = findBullshcript() ? false : "no built BullShcript checkout (set D1_BULLSHCRIPT_DIR)";
const bundlesFile = bundlesPathFor("moon_raid_1");
const skipReplay = skipCompile
  ? skipCompile
  : !bundlesFile
    ? "D1_BUNDLES_DIR is not set to the content export folder holding moon_raid_1.json"
    : false;
if (skipReplay) {
  console.log(`# moon_raid_1 replay skipped: ${skipReplay}`);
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

// A scratch copy of the folder with the world's binder beside it.
function folderWithBinder() {
  const dir = mkdtempSync(join(tmpdir(), "moon_raid_1-"));
  cpSync(FOLDER, dir, { recursive: true });
  mkdirSync(join(dir, "bs/activities/common"), { recursive: true });
  writeFileSync(
    join(dir, "bs/activities/common/raid_common.bs"),
    [
      '@activity_bundle("raid_common")',
      "class c_encounter__raid_common : c_encounter:",
      "    lifetime lifetime",
      "    timer lifetime_timer",
      "",
      "    def import():",
      "        success = lifetime.import_only_bind(lifetime_timer)",
      "        return success",
      "",
    ].join("\n")
  );
  return dir;
}

describe("the Crota's End script folder", () => {
  it("carries the licence header in every script", () => {
    const files = sourceFiles(FOLDER);
    assert.ok(files.length >= 15, "the folder has its scripts");
    for (const path of files) {
      const head = readFileSync(path, "utf8").split("\n", 2);
      assert.match(head[0], /^# SPDX-FileCopyrightText: /, path);
      assert.equal(head[1], "# SPDX-License-Identifier: GPL-2.0-or-later", path);
    }
  });

  it("is what D1_SCRIPTS_DIR_FOR=moon_raid_1=<folder> names", () => {
    assert.equal(scriptsDirFromEnv({ D1_SCRIPTS_DIR_FOR: `moon_raid_1=${FOLDER}` }, "moon_raid_1"), FOLDER);
    assert.ok(existsSync(join(FOLDER, "es/moon_raid_1/moon_raid_1.es")));
  });

  it("compiles with no errors and starts activity moon_raid_1 with six phases in order", { skip: skipCompile }, async () => {
    const bs = await loadBullshcript();
    const scripts = ScriptSet.fromDir(bs.api, folderWithBinder());
    const activity = scripts.activity("moon_raid_1");
    assert.ok(activity, "a script starts moon_raid_1");
    assert.deepEqual(activity.phases.map((p) => p.name), PHASES);
    assert.equal(activity.missions.length, 6);
    const errors = [...scripts.errorsByPath].flatMap(([path, list]) => list.map((e) => `${path}:${e}`));
    assert.deepEqual(errors, []);
    for (const [name, group] of Object.entries(ENCOUNTERS)) {
      assert.equal(bs.api.fnv1(name) >>> 0, group, `${name} is fnv1 of its bundle's group id`);
    }
  });
});

describe("the Crota's End replay on the content export", { skip: skipReplay }, () => {
  it("runs from phase 0 to activity_complete through the six phases in order, every assist logged", async () => {
    const bs = await loadBullshcript();
    const scripts = ScriptSet.fromDir(bs.api, folderWithBinder());
    const bundles = readBundlesFile(bundlesFile);
    const session = await ActivitySession.create({
      activity: "moon_raid_1",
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
      "the six phases, once each, in order"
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
