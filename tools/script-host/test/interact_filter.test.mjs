// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The generated interaction classes (the story missions' <world>_interact.esu and strike_overlord's placement) reach
// the client as an interactable with a filter, the one form 56578 encodes: the class raises an activity flag on the
// players, adds the players with the flag to its object filter and gives the filter to the interactable. The static
// checks read the committed scripts; the replay needs the private content export (D1_BUNDLES_DIR) and skips without it.
// Offline: no emulator, no client, no player. Nothing here says a keypad works in game.

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { loadBullshcript } from "../src/bullshcript.mjs";
import { IncidentTable } from "../src/incidents.mjs";
import { ScriptSet, synthesiseLifetimeBinders } from "../src/scripts.mjs";
import { ActivitySession, bundlesPathFor, readBundlesFile } from "../src/session.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPTS = resolve(HERE, "../../../ps4/scripts/56578");

const classes = [];
for (const world of readdirSync(SCRIPTS, { withFileTypes: true })) {
  if (!world.isDirectory()) continue;
  const dir = join(SCRIPTS, world.name, "es", world.name);
  if (!existsSync(dir)) continue;
  for (const file of readdirSync(dir)) {
    if (file === `${world.name}_interact.esu` || file === "strike_overlord_placement.esu") classes.push(join(dir, file));
  }
}

describe("interaction classes with an object filter", () => {
  it("find the generated classes", () => {
    assert.ok(classes.length >= 19, `the folder holds the classes (${classes.length})`);
  });

  it("use the filter form: a raised activity flag, its players in the filter, the filter on the interactable", () => {
    for (const path of classes) {
      const text = readFileSync(path, "utf8");
      assert.ok(!text.includes("enable_all_players"), `${path} does not enable all players`);
      for (const line of [
        "activity_flag _activity_flag",
        "_activity_flag.import_only_bind(_object.import_identifier())",
        "_object_filter.add_players_with_activity_flag(_activity_flag)",
        "_use.set_enabled_player_filter(_object_filter)",
        "_activity_flag.activate()",
        "_activity_flag.clear()",
      ]) {
        assert.ok(text.includes(line), `${path} has ${line}`);
      }
    }
  });
});

const world = "act_cosmo_m1_dome_a";
const bundlesFile = bundlesPathFor(world, process.env);
const skipReplay = bundlesFile ? false : "no content export (set D1_BUNDLES_DIR)";
if (skipReplay) console.log(`# skipped: ${skipReplay}`);

describe("The Dark Within's keypad (obj_placement_m1_o1b) on the content export", { skip: skipReplay }, () => {
  it("raises the flag and sends the interactable with its filter row", async () => {
    const bs = await loadBullshcript();
    const bundles = readBundlesFile(bundlesFile);
    const synth = synthesiseLifetimeBinders(ScriptSet.fromDir(bs.api, join(SCRIPTS, world)), bundles);
    const session = await ActivitySession.create({
      activity: world,
      assist: { kinds: new Set(["squad", "trigger", "interactable", "cinematic", "ready"]), seconds: 20 },
      bs,
      bundles,
      emit: () => undefined,
      incidents: IncidentTable.load(),
      phaseIndex: 0,
      scripts: synth.scripts,
    });
    const messages = [];
    messages.push(...session.handle({ type: "start" }), ...session.handle({ key: "0", type: "player_spawned" }));
    for (let tick = 1; tick <= 120 * session.tickHz; tick++) messages.push(...session.handle({ now: tick, type: "tick" }));
    const flag = messages.find((m) => m.type === "activity_flag");
    assert.ok(flag?.active, "the activity flag is raised");
    const states = messages
      .filter((m) => m.type === "rows")
      .flatMap((m) => m.changes)
      .filter((c) => c.kind === "object" && c.state.interactable?.filter);
    assert.ok(states.length > 0, "an object with an interactable carries a filter row");
    assert.equal(states[0].state.interactable.filter.typeId, 33, "the filter is an ObjectFilter row");
    assert.ok(!messages.some((m) => m.type === "log" && /enable_all_players/.test(m.text)), "no enable_all_players call");
  });
});
