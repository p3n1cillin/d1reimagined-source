// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The Dark Within (act_cosmo_m1_dome_a): the upper-dome objective ends 0.8 s after the Hive wizard has appeared and died (not on every upper squad),
// and the activity completes 1.7 s after a player is in the trigger volume on the upper floor's far side, as the original mission script does (order and values only).
// Script text only: offline, nothing here says the mission ends in game.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const world = "act_cosmo_m1_dome_a";
const dir = join(resolve(HERE, "../../../ps4/scripts/56578"), world, "es", world, world);
const text = (f) => readFileSync(join(dir, f), "utf8");
const inOrder = (body, steps) => {
  const at = steps.map((s) => {
    const i = body.indexOf(s);
    assert.ok(i >= 0, `has ${s}`);
    return i;
  });
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
};

describe("The Dark Within's ending", () => {
  it("phase 2 waits for the wizard to appear, then die, then 0.8 s, then ends the objective", () => {
    const p = text(`${world}_mission2.esp`);
    inOrder(p, [
      "enc_dome_a_m1.begin_upper()", "sleep_until(enc_dome_a_m1.wizard_seen())", "sleep_until(enc_dome_a_m1.wizard_dead())", "sleep(0.8)", "obj_m1_o2.finish()",
    ]);
    assert.doesNotMatch(p, /upper_cleared/);
  });
  it("phase 3 waits for the far-side trigger, then 1.7 s, then completes the activity", () => {
    const p = text(`${world}_mission3.esp`);
    inOrder(p, ["sleep_until(enc_dome_a_m1.far_side_reached())", "sleep(1.7)", "set_activity_complete()"]);
    assert.doesNotMatch(p, /sleep\(3\)/);
  });
  it("the encounter declares the trigger with its volume and places the last rush squads after the wizard dies", () => {
    const e = text("enc_dome_a_m1.es");
    assert.match(e, /player_trigger pt_upper_rush02_spawn bind\(tv_upper_rush02_spawn\)/);
    const u = e.slice(e.indexOf("script sc_upper():"), e.indexOf("def wizard_seen"));
    inOrder(u, ["sq_hive_upper_wizard01]", "sleep_until(squads_dead([sq_hive_upper_wizard01], []))", "place_squads([sq_hive_upper_rush02, sq_hive_upper_back02]"]);
    assert.match(e, /def wizard_seen\(\):\n {4}return sq_hive_upper_wizard01\.alive_count\(\) > 0/);
    assert.match(e, /def wizard_dead\(\):\n {4}return sq_hive_upper_wizard01\.alive_count\(\) == 0/);
  });
});
