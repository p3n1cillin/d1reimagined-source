// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The lifetime binder the script host writes from a content bundle's rows,
// on synthetic bundles and scripts made up for the test.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findBullshcript, loadBullshcript } from "../src/bullshcript.mjs";
import { lifetimeBinderBundles, lifetimeBinderSource, ScriptSet, synthesiseLifetimeBinders } from "../src/scripts.mjs";

const skip = findBullshcript() ? false : "no built BullShcript checkout (set D1_BULLSHCRIPT_DIR)";

const ROOT = {
  path: "es/testland/test_root/test_root.es",
  text: `@activity_bundle("test_root")
@activity("test_root")
`,
};
const row = (name, typeId, typeIndex) => ({ name, nameHash: typeIndex, typeId, typeIndex });
const binder = (bundle, names = ["lifetime", "lifetime_timer"]) => ({
  bundle,
  rows: [row(names[0], 16, 0), row(names[1], 17, 1), row("scoreboard", 15, 2), row("players[0]", 12, 3), row("hard_wipe_globals", 34, 4)],
  tag: 1,
});

describe("the synthesised lifetime binder", { skip }, () => {
  it("is written for a bundle of only a lifetime, its timer and rows no script declares", async () => {
    const bs = await loadBullshcript();
    const scripts = new ScriptSet(bs.api, [ROOT]);
    const bundles = [binder(0x24c67333), binder(0xabcdef01, ["life", "life_timer"])];
    assert.deepEqual(lifetimeBinderBundles(scripts, bundles).map((b) => [b.bundle, b.lifetime, b.timer]), [
      [0x24c67333, "lifetime", "lifetime_timer"],
      [0xabcdef01, "life", "life_timer"],
    ]);
    const synth = synthesiseLifetimeBinders(scripts, bundles);
    assert.deepEqual(synth.notes, [
      "synthesised a lifetime binder for bundle 0x24c67333",
      "synthesised a lifetime binder for bundle 0xabcdef01",
    ]);
    assert.deepEqual([...synth.scripts.errorsByPath], [], "the written binders compile");
    const file = synth.scripts.scriptForBundle(0x24c67333);
    assert.ok(file, "a script is now the script of the group");
    assert.ok(synth.scripts.scriptForBundle(0xabcdef01));
    assert.match(lifetimeBinderSource({ bundle: 0x24c67333, lifetime: "lifetime", timer: "lifetime_timer" }), /class c_encounter__b24c67333 : c_encounter:/);
    assert.ok(synth.scripts.activity("test_root"), "the set's own scripts are kept");
  });

  it("leaves a bundle alone when a script already is its script, or it holds anything else", async () => {
    const bs = await loadBullshcript();
    const own = {
      path: "bs/activities/common/own_binder.bs",
      text: `@activity_bundle(0x24C67333)
class c_encounter__own : c_encounter:
    lifetime lifetime
    timer lifetime_timer
`,
    };
    const scripts = new ScriptSet(bs.api, [ROOT, own]);
    const withSquad = binder(0x1111);
    withSquad.rows.push(row("sq_a", 1, 5));
    const noTimer = { bundle: 0x2222, rows: [row("lifetime", 16, 0)], tag: 1 };
    assert.deepEqual(lifetimeBinderBundles(scripts, [binder(0x24c67333), withSquad, noTimer]), []);
    const synth = synthesiseLifetimeBinders(scripts, [binder(0x24c67333), withSquad, noTimer]);
    assert.equal(synth.scripts, scripts, "the same set when nothing is needed");
    assert.deepEqual(synth.notes, []);
  });
});
