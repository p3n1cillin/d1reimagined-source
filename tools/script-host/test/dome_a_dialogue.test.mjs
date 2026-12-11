// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The Dark Within (act_cosmo_m1_dome_a): the Ghost's dialogue lines (Sequence rows with a blueprint) are started where the
// 56578 reference script starts them. The text checks run anywhere; the replay needs the private content export
// (D1_BUNDLES_DIR) and skips without it. Offline: the host's own sequence rows in a script replay with synthetic assists.
// Nothing here says a line is heard in game.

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
const DIR = join(SCRIPTS, world, "es", world, world);

// the order the reference starts them in (from the party being ready), the first five at once
const ORDER = [
  "seq_d_o1_s018", "seq_d_o1_s02", "seq_d_o2_s015", "seq_d_o2_s04", "seq_m_intro", // ready
  "seq_d_o1_s015", // 1.5 s + 1.3 s after ready
  "seq_d_o2_s02", // the first objective reached
  "seq_d_o2_s03", // once the line before it is done
  "seq_d_o3_s012", // the third objective reached
];
// reference lines that start from point triggers this script does not declare: never started here
const SKIPPED = ["seq_d_o3_s01", "seq_d_o3_s016", "seq_d_o3_s05", "seq_m_outro", "seq_m_cue1", "seq_hive_wave_announce"];

describe("The Dark Within's dialogue script text", () => {
  const phase = readFileSync(join(DIR, `${world}_mission1.esp`), "utf8");
  const lines = readFileSync(join(DIR, "bundle_8bd80dbe.es"), "utf8");
  it("starts the lines in the reference's order and waits for the scan line with a timeout", () => {
    const at = (s, from = 0) => {
      const i = phase.indexOf(s, from);
      assert.ok(i >= 0, `has ${s}`);
      return i;
    };
    const main = at("script main():");
    const order = [
      "bundle_8bd80dbe.begin_lines()",
      "bundle_8bd80dbe.first_line()",
      "obj_m1_o1a.announce()",
      "sleep_until(obj_m1_o1a.reached())",
      "bundle_8bd80dbe.door_line()",
      "bundle_8bd80dbe.stop_early_lines()",
      "sleep_until(obj_m1_o1c.reached())",
      "bundle_8bd80dbe.basement_line()",
    ].map((s) => at(s, main));
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
    const door = lines.slice(lines.indexOf("def door_line():"));
    assert.ok(door.indexOf("seq_d_o2_s02.start()") < door.indexOf("sc_scan_line.wake()"));
    assert.ok(lines.includes("sleep_until_timeout(seq_d_o2_s02.is_done(), 6.3)"), "the scan line waits with a timeout");
    assert.ok(!phase.includes("sequence "), "the phase file declares no sequence: its members must be rows of its own bundle");
  });
  it("starts none of the point-trigger lines", () => {
    for (const n of SKIPPED) assert.ok(!new RegExp(`${n}\.start\(\)`).test(phase + lines), `${n} not started`);
  });
});

const skip = bundlesPathFor(world, process.env) ? false : "no content export (set D1_BUNDLES_DIR)";
if (skip) console.log(`# skipped: ${skip}`);

async function replay(kinds, seconds) {
  const bs = await loadBullshcript();
  const bundles = readBundlesFile(bundlesPathFor(world, process.env));
  const synth = synthesiseLifetimeBinders(ScriptSet.fromDir(bs.api, join(SCRIPTS, world)), bundles);
  const session = await ActivitySession.create({
    activity: world,
    assist: { kinds: new Set(kinds), seconds },
    bs,
    bundles,
    emit: () => undefined,
    incidents: IncidentTable.load(),
    phaseIndex: 0,
    scripts: synth.scripts,
  });
  const names = new Map(); // "bundle:typeIndex" -> name, for the Sequence rows
  for (const b of bundles.bundles ?? bundles) {
    for (const r of b.rows ?? []) if (r.typeId === 5) names.set(`${b.bundle}:${r.typeIndex}`, r);
  }
  const played = []; // { name, t } the first time each row goes to the playing state
  const seen = new Set();
  const record = (list, t) => {
    for (const m of list) {
      if (m.type !== "rows") continue;
      for (const c of m.changes) {
        if (c.kind !== "sequence" || !c.state?.playing) continue;
        const row = names.get(`${c.item.bundle}:${c.item.typeIndex}`);
        if (!row || seen.has(row.name)) continue;
        seen.add(row.name);
        played.push({ name: row.name, t: t / session.tickHz, row });
      }
    }
  };
  const first = [...session.handle({ type: "start" }), ...session.handle({ key: "0", type: "player_spawned" })];
  record(first, 0);
  const limit = 400 * session.tickHz; // ours: enough script seconds to pass the basement's waits
  for (let tick = 1; tick <= limit; tick++) record(session.handle({ now: tick, type: "tick" }), tick);
  return played;
}

describe("The Dark Within's dialogue on the content export", { skip }, () => {
  it("with assisted triggers: each wired line reaches the playing state, in the reference's order", async () => {
    const played = await replay(["squad", "trigger", "interactable", "cinematic", "ready"], 20);
    const got = played.map((p) => p.name);
    console.log(`# timeline (script seconds): ${played.map((p) => `${p.name}@${p.t.toFixed(1)}`).join(" ")}`);
    // the five ready lines share a tick, so their relative order is the order of their starts in the script
    assert.deepEqual(got, ORDER);
    for (const p of played) assert.ok(p.row.sequenceHasBlueprint && p.row.sequenceDurationSeconds > 0, `${p.name} has a blueprint and a duration`);
    const t = Object.fromEntries(played.map((p) => [p.name, p.t]));
    assert.ok(Math.abs(t.seq_d_o1_s015 - t.seq_d_o1_s018 - 2.8) < 0.5, "the first line 1.5 + 1.3 s after ready");
    assert.ok(t.seq_d_o2_s02 > t.seq_d_o1_s015 && t.seq_d_o2_s03 > t.seq_d_o2_s02 && t.seq_d_o3_s012 > t.seq_d_o2_s03);
    assert.ok(t.seq_d_o2_s03 - t.seq_d_o2_s02 <= 6.3 + 0.5, "the scan line follows within the first line's duration plus the margin");
    for (const n of SKIPPED) assert.ok(!got.includes(n), `${n} is not started`);
  });
});
