// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The generated objective classes of an objective whose export holds the row <objective>._nav_point (the *_nav.esu
// classes) bind that row, call nav_point_activate before set_active() and nav_point_clear() in finish(). The static
// checks read the committed scripts; the replay needs the private content export (D1_BUNDLES_DIR) and skips without it.
// The replay reports per world: objectives announced / with a paired nav row / shown (the playerObjective row carries
// navPoints[0], a NavPoint row, typeId 0x2C). The host hands the runtime the NavPoint rows (the runtime's navPoints option); without them the native logs
// "no NavPoint position" and the test fails.
// Offline: no emulator, no client. Nothing here says a waypoint draws in game.

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { loadBullshcript } from "../src/bullshcript.mjs";
import { IncidentTable } from "../src/incidents.mjs";
import { ScriptSet, synthesiseLifetimeBinders } from "../src/scripts.mjs";
import { ActivitySession, bundlesPathFor, readBundlesFile } from "../src/session.mjs";
import { types56578 } from "../src/types56578.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPTS = resolve(HERE, "../../../ps4/scripts/56578");
const NAV_POINT_TYPE = 0x2c; // NavPoint in the 56578 type table; checked against types56578 in replay()

const classes = [];
const worlds = [];
for (const world of readdirSync(SCRIPTS, { withFileTypes: true })) {
  if (!world.isDirectory()) continue;
  const dir = join(SCRIPTS, world.name, "es", world.name);
  if (!existsSync(dir)) continue;
  for (const file of readdirSync(dir)) {
    if (/_nav\.esu$/.test(file)) {
      classes.push(join(dir, file));
      if (!worlds.includes(world.name)) worlds.push(world.name);
    }
  }
}

describe("objective classes with a navigation point", () => {
  it("find the generated classes", () => {
    assert.ok(classes.length >= 40, `the folder holds the classes (${classes.length})`);
  });

  it("bind the row, activate it before set_active() and clear it in finish()", () => {
    for (const path of classes) {
      const lines = readFileSync(path, "utf8").split(/\r?\n/);
      const at = (text) => lines.indexOf(text);
      assert.ok(at("nav_point _nav_point") >= 0, `${path} declares the nav point`);
      const activate = at("    _player_objective.nav_point_activate(_nav_point)");
      const active = at("    _player_objective.set_active()");
      assert.ok(activate >= 0 && activate < active, `${path} activates the nav point before set_active()`);
      const finish = at("def finish():");
      const clear = at("    _player_objective.nav_point_clear()");
      assert.ok(finish >= 0 && clear > finish, `${path} clears the nav point in finish()`);
    }
  });

  it("no class without the row calls the native", () => {
    for (const world of readdirSync(SCRIPTS, { withFileTypes: true })) {
      if (!world.isDirectory()) continue;
      const dir = join(SCRIPTS, world.name, "es", world.name);
      if (!existsSync(dir)) continue;
      for (const file of readdirSync(dir)) {
        if (!file.endsWith(".esu") || file.endsWith("_nav.esu")) continue;
        const text = readFileSync(join(dir, file), "utf8");
        assert.ok(!/nav_point_(activate|clear)\(/.test(text), `${file} has no nav point calls`);
      }
    }
  });
});

const SECONDS = 7200; // ours: a generous replay budget in script seconds
const ASSIST_SECONDS = 20; // ours: the lab assist's delay in these offline replays

async function replay(world) {
  const bs = await loadBullshcript();
  assert.equal(types56578(bs.api.ActivityBundleItemType).NavPoint, NAV_POINT_TYPE, "NavPoint row type");
  const bundles = readBundlesFile(bundlesPathFor(world, process.env));
  const synth = synthesiseLifetimeBinders(ScriptSet.fromDir(bs.api, join(SCRIPTS, world)), bundles);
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
  const messages = [];
  messages.push(...session.handle({ type: "start" }), ...session.handle({ key: "0", type: "player_spawned" }));
  for (let tick = 1; tick <= SECONDS * session.tickHz; tick++) {
    const out = session.handle({ now: tick, type: "tick" });
    messages.push(...out);
    if (out.some((m) => m.type === "ended")) break;
  }
  return { bundles, messages };
}

// objective row (bundle:index) -> its paired nav row index, from the names: <name>._player_objective / <name>._nav_point.
function pairs(bundles) {
  const out = new Map();
  for (const tag of Array.isArray(bundles.bundles) ? bundles.bundles : Object.values(bundles.bundles ?? {})) {
    const navs = new Map();
    for (const r of tag.rows) {
      if (r.name?.endsWith("._nav_point") && r.typeId === NAV_POINT_TYPE) navs.set(r.name.slice(0, -"._nav_point".length), r.typeIndex);
    }
    for (const r of tag.rows) {
      if (!r.name?.endsWith("._player_objective")) continue;
      const nav = navs.get(r.name.slice(0, -"._player_objective".length));
      out.set(`${tag.bundle}:${r.typeId}:${r.typeIndex}`, nav);
    }
  }
  return out;
}

const first = worlds[0];
const skipReplay = first && bundlesPathFor(first, process.env) ? false : "no content export (set D1_BUNDLES_DIR)";
if (skipReplay) console.log(`# skipped: ${skipReplay}`);

describe("every changed world: an announced objective with a paired nav row shows its waypoint", { skip: skipReplay }, () => {
  const table = [];
  for (const world of worlds) {
    it(world, async () => {
      const { bundles, messages } = await replay(world);
      const paired = pairs(bundles);
      const announced = new Set();
      const shown = new Set();
      for (const change of messages.filter((m) => m.type === "rows").flatMap((m) => m.changes)) {
        if (change.kind !== "playerObjective" || ![1, 2].includes(change.state.state)) continue;
        const key = `${change.item.bundle}:${change.item.typeId}:${change.item.typeIndex}`;
        announced.add(key);
        const nav = change.state.navPoints?.[0]?.ref;
        if (nav && paired.get(key) === nav.typeIndex && nav.typeId === NAV_POINT_TYPE && nav.bundle === change.item.bundle) shown.add(key);
      }
      const withNav = [...announced].filter((k) => paired.get(k) !== undefined);
      table.push(`${world}: objectives ${announced.size} / with nav ${withNav.length} / shown ${shown.size}`);
      console.log(`# ${table.at(-1)}`);
      const logs = messages.filter((m) => m.type === "log").map((m) => m.text);
      const called = logs.filter((l) => /nav_point_activate\(/.test(l));
      assert.ok(called.length > 0, `${world}: the scripts call nav_point_activate`);
      assert.ok(!called.some((l) => /no NavPoint position/.test(l)), `${world}: the host gives the runtime its NavPoint rows`);
      assert.deepEqual([...shown].sort(), withNav.sort(), `${world}: every announced objective with a nav row shows it`);
    });
  }
});
