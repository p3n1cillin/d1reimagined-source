// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The Dark Within (act_cosmo_m1_dome_a): the basement keypad (obj_placement_m1_o1b) drives the console's device position
// (0.4, then 1) and then opens the basement door (o_door01, device position 1), and nothing opens without a use. The
// replay needs the private content export (D1_BUNDLES_DIR) and skips without it. Offline: the host's own object rows in a
// script replay with a synthetic assisted use. Nothing here says the door opens in game.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { loadBullshcript } from "../src/bullshcript.mjs";
import { IncidentTable } from "../src/incidents.mjs";
import { ScriptSet, synthesiseLifetimeBinders } from "../src/scripts.mjs";
import { ActivitySession, bundlesPathFor, readBundlesFile } from "../src/session.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPTS = resolve(HERE, "../../../ps4/scripts/56578");
const world = "act_cosmo_m1_dome_a";
const ENC = join(SCRIPTS, world, "es", world, world, "enc_dome_a_m1.es");

describe("The Dark Within's basement script text", () => {
  const text = readFileSync(ENC, "utf8");
  it("opens the door only after the keypad is used, in the reference's order", () => {
    const body = text.slice(text.indexOf("script sc_basement():"), text.indexOf("def begin_upper():"));
    const at = (s) => {
      const i = body.indexOf(s);
      assert.ok(i >= 0, `has ${s}`);
      return i;
    };
    const order = [
      "sleep_until(obj_placement_m1_o1b.used())",
      "keypad.set_device_position(0.4)",
      "keypad.set_device_position(1)",
      "place_squads([sq_hive_basement_thrall01, sq_hive_basement_troopers01], [])",
      "o_door01.set_device_position(1)",
      "place_squads([sq_hive_scare02b], [])",
      "place_squads([sq_hive_scare02a, sq_hive_scare02c], [])",
      "place_squads([sq_hive_scare02d], [])",
    ].map(at);
    assert.deepEqual(order, [...order].sort((a, b) => a - b), "the steps come in the reference's order");
    assert.ok(!text.slice(0, text.indexOf("script sc_basement():")).includes("set_device_position"), "no device write outside the script");
  });
});

const skip = bundlesPathFor(world, process.env) ? false : "no content export (set D1_BUNDLES_DIR)";
if (skip) console.log(`# skipped: ${skip}`);

async function replay(kinds) {
  const bs = await loadBullshcript();
  const bundles = readBundlesFile(bundlesPathFor(world, process.env));
  const synth = synthesiseLifetimeBinders(ScriptSet.fromDir(bs.api, join(SCRIPTS, world)), bundles);
  const session = await ActivitySession.create({
    activity: world,
    assist: { kinds: new Set(kinds), seconds: 20 }, // ours: the lab assist's delay in these offline replays
    bs,
    bundles,
    emit: () => undefined,
    incidents: IncidentTable.load(),
    phaseIndex: 0,
    scripts: synth.scripts,
  });
  const messages = [];
  messages.push(...session.handle({ type: "start" }), ...session.handle({ key: "0", type: "player_spawned" }));
  const limit = 400 * session.tickHz; // ours: enough script seconds to pass the basement's waits
  const device = []; // [seconds, "console" | "door", position], in the order the host sends them
  const record = (list, t) => {
    for (const m of list) {
      if (m.type !== "rows") continue;
      for (const c of m.changes) {
        if (c.kind !== "object" || !c.state?.device) continue;
        const key = `${c.item.bundle}:${c.item.typeIndex}`;
        device.push({ key, position: c.state.device.position, t: t / session.tickHz, interactable: Boolean(c.state.interactable) });
      }
    }
  };
  record(messages, 0);
  for (let tick = 1; tick <= limit; tick++) {
    const out = session.handle({ now: tick, type: "tick" });
    record(out, tick);
    messages.push(...out);
  }
  return { device, messages };
}

describe("The Dark Within's keypad on the content export", { skip }, () => {
  it("with an assisted use: the console at 0.4, then 1, then o_door01 at 1", async () => {
    const { device, messages } = await replay(["squad", "trigger", "interactable", "cinematic", "ready"]);
    assert.ok(messages.some((m) => m.type === "log" && /ASSIST.*obj_placement_m1_o1b\.used\(\)/.test(m.text)), "the use was assisted");
    const console_ = device.filter((d) => d.interactable);
    const door = device.filter((d) => !d.interactable);
    assert.equal(console_.length, 2, "the console's device is written twice");
    assert.ok(Math.abs(console_[0].position - 0.4) < 1e-6, `first 0.4 (${console_[0].position})`);
    assert.equal(console_[1].position, 1);
    assert.equal(door.length, 1, "the door's device is written once");
    assert.equal(door[0].position, 1);
    assert.ok(console_[0].t < console_[1].t && console_[1].t < door[0].t, "console 0.4, console 1, then the door");
    // the reference script's timing: 5.2 s between the console's writes, 1.1 + 2.7 s from the second to the door
    assert.ok(Math.abs(console_[1].t - console_[0].t - 5.2) < 0.5, "5.2 s between the console writes");
    assert.ok(Math.abs(door[0].t - console_[1].t - 3.8) < 0.5, "3.8 s from the console's 1 to the door");
    const wrote = messages.filter((m) => m.type === "log" && /o_door01 .*device position/.test(m.text));
    assert.equal(wrote.length, 1);
  });

  it("without a use: no device write, the door stays closed", async () => {
    const { device } = await replay(["squad", "trigger", "cinematic", "ready"]);
    assert.deepEqual(device, [], "no object row carries a device position");
  });
});
