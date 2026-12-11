// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The Warmind (act_cosmo_m2_dome_c), phase 1: obj_m2_o1 ends when a player uses the vehicle grid's placement
// (obj_placement_m2_o1, in the Cosmodrome ambient bundle 0xa2f66e1a), not on walking into pm_delta_n. Arming the placement is
// inferred (the original mission script declares it but does not arm it), and the generated README says so. The text checks
// need only the committed scripts; the export check needs the private content export (D1_BUNDLES_DIR) and skips without it.
// Offline: nothing here says the prompt appears in game.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { bundlesPathFor, readBundlesFile } from "../src/session.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const WM = "act_cosmo_m2_dome_c";
const FOLDER = join(resolve(HERE, "../../../ps4/scripts/56578"), WM);
const ES = join(FOLDER, "es", WM, WM);
const GROUP = 0xa2f66e1a;

describe("The Warmind's vehicle grid, script text", () => {
  const phase = readFileSync(join(ES, `${WM}_mission1.esp`), "utf8");
  const main = phase.slice(phase.indexOf("script main():"));

  it("phase 1 arms the grid, places the squads and ends on the grid's use", () => {
    const order = [
      "obj_m2_o1.announce()",
      "bundle_a2f66e1a.arm_grid()",
      "bundle_51f665ba.place_tank()",
      "bundle_6071a5f0.place_road()",
      "sleep_until(bundle_a2f66e1a.grid_used() or pm_delta_n.test_any_inside())",
      "obj_m2_o1.finish()",
    ].map((s) => {
      const i = main.indexOf(s);
      assert.ok(i >= 0, `has ${s}`);
      return i;
    });
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
    assert.ok(main.indexOf("arm_grid()") < main.indexOf("pm_delta_n.test_any_inside()"), "the grid is armed before the wait");
    assert.match(main, /sleep_until\(\w+\.grid_used\(\) or pm_delta_n\.test_any_inside\(\)\)/, "ends on either the grid's use or the area");
    assert.match(phase, /^player_monitor pm_delta_n$/m, "pm_delta_n stays declared");
    assert.match(phase, /^encounter_handle bundle_a2f66e1a$/m);
  });

  it("the ambient bundle's script names its id, declares the placement and arms it", () => {
    const t = readFileSync(join(ES, "bundle_a2f66e1a.es"), "utf8");
    assert.ok(t.split(/\r?\n/).includes("@activity_bundle(0xa2f66e1a)"));
    assert.match(t, new RegExp(`^${WM}_interact obj_placement_m2_o1$`, "m"));
    assert.match(t, /def arm_grid\(\):\n {4}obj_placement_m2_o1\.arm\(\)/);
    assert.match(t, /def grid_used\(\):\n {4}return obj_placement_m2_o1\.used\(\)/);
    assert.ok(!t.includes("o_sparrow_pod_cage.create"), "the pod cage is not created");
  });

  it("the phase comment and README say the area fallback is ours", () => {
    assert.match(phase, /area fallback is ours/);
    assert.match(readFileSync(join(FOLDER, "README.md"), "utf8"), /area fallback is ours/);
  });

  it("the README labels the arming as inferred", () => {
    const r = readFileSync(join(FOLDER, "README.md"), "utf8");
    assert.match(r, /declares the placement but does not arm it/);
  });
});

const exportPath = bundlesPathFor(WM, process.env);
const skip = exportPath ? false : "no content export (set D1_BUNDLES_DIR)";
if (skip) console.log(`# skipped: ${skip}`);

describe("The Warmind's vehicle grid on the content export", { skip }, () => {
  it("the placement's rows are in the ambient bundle, not the phase bundle", () => {
    const bundles = readBundlesFile(exportPath).bundles;
    const names = (g) => new Set((bundles.find((b) => b.bundle >>> 0 === g)?.rows ?? []).map((r) => r.name));
    const ambient = names(GROUP);
    for (const n of ["obj_placement_m2_o1._object", "obj_placement_m2_o1._object_filter"]) assert.ok(ambient.has(n), `${n} is in 0xa2f66e1a`);
    const phaseBundle = names(0x79d97fdd);
    assert.ok(phaseBundle.has("cosmo_m2_phase00_delta_n.obj_m2_o1"));
    assert.ok(![...phaseBundle].some((n) => n.startsWith("obj_placement_m2_o1")), "the phase bundle holds no placement");
  });
});
