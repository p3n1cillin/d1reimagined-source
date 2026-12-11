// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// A Stranger's Call (act_venus_m01_engineering): the two sensor objectives wait 54 s and 40 s (the 56578 reference
// timing) and the Vex block (the conflux) is done when a player uses its interactable, not when the marching squads die.
// Offline replay on the private content export (D1_BUNDLES_DIR); the replay skips without it, saying so. No emulator, no
// client, no player: nothing here says the conflux can be used in game.

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { findBullshcript, loadBullshcript } from "../src/bullshcript.mjs";
import { IncidentTable } from "../src/incidents.mjs";
import { ScriptSet, synthesiseLifetimeBinders } from "../src/scripts.mjs";
import { ActivitySession, bundlesPathFor, readBundlesFile } from "../src/session.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const WORLD = "act_venus_m01_engineering";
const FOLDER = resolve(HERE, "../../../ps4/scripts/56578", WORLD);
const ES = join(FOLDER, "es", WORLD, WORLD);

const bundlesFile = bundlesPathFor(WORLD);
const skipReplay = bundlesFile && existsSync(bundlesFile) && findBullshcript() ? false : "no content export (set D1_BUNDLES_DIR) or no BullShcript checkout";
if (skipReplay) console.log(`# venus_m01 conflux replay skipped: ${skipReplay}`);

const text = (name) => readFileSync(join(ES, name), "utf8");

// One replay; assisted kinds name what the lab assist may release (the interactable is the player's use of the conflux).
async function replay(kinds, limitSeconds) {
  const bs = await loadBullshcript();
  const bundles = readBundlesFile(bundlesFile);
  const synth = synthesiseLifetimeBinders(ScriptSet.fromDir(bs.api, FOLDER), bundles);
  const session = await ActivitySession.create({
    activity: WORLD,
    assist: { kinds: new Set(kinds), seconds: 20 },
    bs,
    bundles,
    emit: () => undefined,
    incidents: IncidentTable.load(),
    phaseIndex: 0,
    scripts: synth.scripts,
  });
  const messages = [];
  const take = (out) => messages.push(...out);
  take(session.handle({ type: "start" }));
  take(session.handle({ key: "0", type: "player_spawned" }));
  const phaseAt = [];
  let completeAt;
  for (let tick = 1; tick <= limitSeconds * session.tickHz; tick++) {
    const out = session.handle({ now: tick, type: "tick" });
    take(out);
    for (const m of out) if (m.type === "phase") phaseAt.push([m.name, Math.round(session.runtime.now)]);
    if (completeAt === undefined && out.some((m) => m.type === "activity_complete")) completeAt = session.runtime.now;
    if (messages.some((m) => m.type === "ended")) break;
  }
  return { completeAt, messages, phaseAt, session };
}

describe("A Stranger's Call sensors and conflux follow the reference", () => {
  it("waits 54 s and 40 s on the sensors and arms the conflux as a filter interaction", () => {
    const sensors = text(`${WORLD}_mission2.esp`);
    assert.match(sensors, /pf_sensor01\.announce\(\)\n\s+sleep\(54\)/);
    assert.match(sensors, /pf_sensor02\.announce\(\)\n\s+sleep\(40\)/);
    const block = text(`${WORLD}_mission4.esp`);
    assert.match(block, /sleep_until\(enc_entrance_m01\.block_used\(\)\)\n\s+pf_vex_block\.finish\(\)/);
    assert.ok(!block.includes("march_cleared"), "the marching squads no longer end the block");
    const enc = text("enc_entrance_m01.es");
    assert.match(enc, /act_venus_m01_engineering_interact pf_vex_block/);
    const klass = readFileSync(join(FOLDER, "es", WORLD, `${WORLD}_interact.esu`), "utf8");
    assert.ok(!klass.includes("enable_all_players"), "the filter form, not enable_all_players");
    assert.ok(klass.includes("add_players_with_activity_flag"));
  });

  describe("replay on the content export", { skip: skipReplay }, () => {
    it("with the player's use of the conflux it runs through kill, resist and the outro", async () => {
      const { completeAt, phaseAt } = await replay(["squad", "trigger", "interactable", "cinematic", "ready"], 3600);
      console.log(`# venus_m01 assisted: ${phaseAt.map(([n, t]) => `${n} ${t}`).join(", ")}; activity_complete at ${Math.round(completeAt)} s`);
      const names = phaseAt.map(([n]) => n);
      assert.deepEqual(names.slice(-3), ["phase_entrance_vex_conflux", "phase_entrance_resist_vex", "phase_engineering_outro"]);
      assert.ok(completeAt !== undefined, "activity_complete");
      const at = Object.fromEntries(phaseAt);
      assert.ok(at.phase_entrance_goto - at.phase_shattered_coast_sensors >= 54 + 40, "both sensor waits are served");
    });

    it("without it the mission stops at the Vex block", async () => {
      const { completeAt, messages, phaseAt } = await replay(["squad", "trigger", "cinematic", "ready"], 1800);
      const names = phaseAt.map(([n]) => n);
      assert.ok(names.includes("phase_entrance_vex_conflux"), "the block phase began");
      assert.ok(!names.includes("phase_entrance_resist_vex"), "kill and resist never began");
      assert.equal(completeAt, undefined, "no activity_complete");
      assert.ok(!messages.some((m) => m.type === "ended"));
    });
  });
});
